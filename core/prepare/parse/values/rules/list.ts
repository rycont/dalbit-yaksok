import {
    Evaluable,
    Expression,
    ListLiteral,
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

export const listStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    *parse(tokens, scope, parse) {
        let yielded = false

        for (const candidate of collectItems(
            [],
            skipSeparators(tokens.slice(1)),
        )) {
            yielded = true
            yield candidate
        }

        // 닫는 대괄호를 찾지 못해 정상 후보가 하나도 없을 때만 실패 복구
        // 후보를 내보낸다. 복구된 목록 노드는 닫는 괄호가 없다는 오류를
        // 품은 채 완성되고, 남은 토큰을 돌려줘 뒤 파싱이 이어지게 한다.
        if (!yielded) {
            yield* recoverItems([], skipSeparators(tokens.slice(1)))
        }

        function* collectItems(
            items: Evaluable[],
            rest: Token[],
        ): ValueParseResult {
            if (rest[0]?.type === TOKEN_TYPE.CLOSING_BRACKET) {
                const consumed = tokens.slice(
                    0,
                    tokens.length - rest.length + 1,
                )

                yield [
                    new ListLiteral(
                        items,
                        new Expression(']', [rest[0]]),
                        consumed,
                    ),
                    rest.slice(1),
                ]
                return
            }

            for (const [item, itemRest] of parse(rest)) {
                const after = skipSeparators(itemRest)

                if (after[0]?.type === TOKEN_TYPE.COMMA) {
                    yield* collectItems(
                        items.concat(item),
                        skipSeparators(after.slice(1)),
                    )
                    continue
                }

                if (after[0]?.type === TOKEN_TYPE.CLOSING_BRACKET) {
                    yield* collectItems(items.concat(item), after)
                }
            }
        }

        // 읽을 수 있는 값까지 읽어 닫는 괄호가 없는 목록 노드를 만든다.
        function* recoverItems(
            items: Evaluable[],
            rest: Token[],
        ): ValueParseResult {
            let acc = items
            let cur = rest

            while (cur.length > 0) {
                const first = parse(cur).next()

                if (first.done) {
                    break
                }

                const [item, itemRest] = first.value
                const after = skipSeparators(itemRest)

                acc = acc.concat(item)

                if (after[0]?.type === TOKEN_TYPE.COMMA) {
                    cur = skipSeparators(after.slice(1))
                    continue
                }

                cur = after
                break
            }

            const consumed = tokens.slice(0, tokens.length - cur.length)

            yield [new ListLiteral(acc, null, consumed), cur]
        }
    },
}
