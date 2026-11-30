import {
    DictLiteral,
    Evaluable,
    Expression,
    KeyValuePair,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { StartingTokenParser, ValueParseResult } from '../rule'

function skipSeparators(tokens: Token[]): Token[] {
    let index = 0

    while (tokens[index]?.type === TOKEN_TYPE.NEW_LINE_IN_SEQUENCE) {
        index++
    }

    return tokens.slice(index)
}

function isKeyToken(token: Token | undefined): token is Token {
    return (
        !!token &&
        [TOKEN_TYPE.IDENTIFIER, TOKEN_TYPE.NUMBER].includes(token.type)
    )
}

export const dictStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACE,
    *parse(tokens, scope, parse) {
        let yielded = false

        for (const candidate of collectPairs(
            [],
            skipSeparators(tokens.slice(1)),
        )) {
            yielded = true
            yield candidate
        }

        // 닫는 중괄호를 찾지 못해 정상 후보가 하나도 없을 때만 실패 복구
        // 후보를 내보낸다. 복구된 사전 노드는 닫는 괄호가 없다는 오류를
        // 품은 채 완성되고, 남은 토큰을 돌려줘 뒤 파싱이 이어지게 한다.
        if (!yielded) {
            yield* recoverPairs([], skipSeparators(tokens.slice(1)))
        }

        function* collectPairs(
            pairs: KeyValuePair[],
            rest: Token[],
        ): ValueParseResult {
            if (rest[0]?.type === TOKEN_TYPE.CLOSING_BRACE) {
                const consumed = tokens.slice(
                    0,
                    tokens.length - rest.length + 1,
                )
                const closing = new Expression('}', [rest[0]])

                yield [new DictLiteral(pairs, closing, consumed), rest.slice(1)]
                return
            }

            const keyToken = rest[0]

            if (!isKeyToken(keyToken) || rest[1]?.type !== TOKEN_TYPE.COLON) {
                return
            }

            const key =
                keyToken.type === TOKEN_TYPE.NUMBER
                    ? parseFloat(keyToken.value)
                    : keyToken.value

            for (const [value, valueRest] of parse(rest.slice(2))) {
                const pair = new KeyValuePair(
                    key,
                    value as Evaluable,
                    [keyToken, rest[1]].concat(value.tokens),
                )

                const after = skipSeparators(valueRest)

                if (after[0]?.type === TOKEN_TYPE.COMMA) {
                    yield* collectPairs(
                        pairs.concat(pair),
                        skipSeparators(after.slice(1)),
                    )
                    continue
                }

                if (after[0]?.type === TOKEN_TYPE.CLOSING_BRACE) {
                    yield* collectPairs(pairs.concat(pair), after)
                    continue
                }

                if (
                    isKeyToken(after[0]) &&
                    after[1]?.type === TOKEN_TYPE.COLON
                ) {
                    yield* collectPairs(pairs.concat(pair), after)
                }
            }
        }

        // 읽을 수 있는 키-값 쌍까지 읽어 닫는 괄호가 없는 사전 노드를 만든다.
        function* recoverPairs(
            pairs: KeyValuePair[],
            rest: Token[],
        ): ValueParseResult {
            let acc = pairs
            let cur = rest

            while (true) {
                const keyToken = cur[0]

                if (
                    !isKeyToken(keyToken) ||
                    cur[1]?.type !== TOKEN_TYPE.COLON
                ) {
                    break
                }

                const first = parse(cur.slice(2)).next()

                if (first.done) {
                    break
                }

                const [value, valueRest] = first.value
                const key =
                    keyToken.type === TOKEN_TYPE.NUMBER
                        ? parseFloat(keyToken.value)
                        : keyToken.value
                const pair = new KeyValuePair(
                    key,
                    value as Evaluable,
                    [keyToken, cur[1]].concat(value.tokens),
                )

                acc = acc.concat(pair)

                const after = skipSeparators(valueRest)

                if (after[0]?.type === TOKEN_TYPE.COMMA) {
                    cur = skipSeparators(after.slice(1))
                    continue
                }

                if (
                    isKeyToken(after[0]) &&
                    after[1]?.type === TOKEN_TYPE.COLON
                ) {
                    cur = after
                    continue
                }

                cur = after
                break
            }

            const consumed = tokens.slice(0, tokens.length - cur.length)

            yield [new DictLiteral(acc, null, consumed), cur]
        }
    },
}
