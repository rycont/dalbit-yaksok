import {
    Evaluable,
    Expression,
    Token,
    TOKEN_TYPE,
    TupleLiteral,
    ValueWithParenthesis,
} from '@dalbit-yaksok/core'
import { StartingTokenParser, ValueParseResult } from '../rule'

function skipSeparators(tokens: Token[]): Token[] {
    let index = 0

    while (tokens[index]?.type === TOKEN_TYPE.NEW_LINE_IN_SEQUENCE) {
        index++
    }

    return tokens.slice(index)
}

export const parenthesisStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    *parse(tokens, scope, parse) {
        const body = skipSeparators(tokens.slice(1))

        if (body[0]?.type === TOKEN_TYPE.CLOSING_PARENTHESIS) {
            const consumed = tokens.slice(0, tokens.length - body.length + 1)
            const closing = new Expression(')', [body[0]])

            yield [new TupleLiteral([], closing, consumed), body.slice(1)]
            return
        }

        let yielded = false

        for (const candidate of collectItems([], body)) {
            yielded = true
            yield candidate
        }

        // 닫는 괄호를 찾지 못해 정상 후보가 하나도 없을 때만 실패 복구
        // 후보를 내보낸다. 복구된 괄호 노드는 닫는 괄호가 없다는 오류를
        // 품은 채 완성되고, 남은 토큰을 돌려줘 뒤 파싱이 이어지게 한다.
        if (!yielded) {
            yield* recoverItems([], body)
        }

        function* collectItems(
            items: Evaluable[],
            rest: Token[],
        ): ValueParseResult {
            for (const [item, itemRest] of parse(rest)) {
                const after = skipSeparators(itemRest)

                if (after[0]?.type === TOKEN_TYPE.CLOSING_PARENTHESIS) {
                    const consumed = tokens.slice(
                        0,
                        tokens.length - after.length + 1,
                    )
                    const closing = new Expression(')', [after[0]])

                    if (items.length === 0) {
                        yield [
                            new ValueWithParenthesis(item, closing, consumed),
                            after.slice(1),
                        ]
                    } else {
                        yield [
                            new TupleLiteral(
                                items.concat(item),
                                closing,
                                consumed,
                            ),
                            after.slice(1),
                        ]
                    }

                    continue
                }

                if (after[0]?.type === TOKEN_TYPE.COMMA) {
                    const afterComma = skipSeparators(after.slice(1))

                    if (
                        afterComma[0]?.type === TOKEN_TYPE.CLOSING_PARENTHESIS
                    ) {
                        const consumed = tokens.slice(
                            0,
                            tokens.length - afterComma.length + 1,
                        )
                        const closing = new Expression(')', [afterComma[0]])

                        yield [
                            new TupleLiteral(
                                items.concat(item),
                                closing,
                                consumed,
                            ),
                            afterComma.slice(1),
                        ]

                        continue
                    }

                    yield* collectItems(items.concat(item), afterComma)
                }
            }
        }

        // 읽을 수 있는 값까지 읽어 닫는 괄호가 없는 괄호 노드를 만든다.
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

            if (acc.length === 1) {
                yield [new ValueWithParenthesis(acc[0], null, consumed), cur]
            } else {
                yield [new TupleLiteral(acc, null, consumed), cur]
            }
        }
    },
}
