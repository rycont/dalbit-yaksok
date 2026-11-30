import {
    EmptyEvaluable,
    Expression,
    IndexFetch,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { ComposingTokenParser } from '../rule'

export const indexCompound: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    *parse(node, tokens, scope, parse) {
        let yielded = false

        for (const [index, rest] of parse(tokens.slice(1))) {
            if (rest[0]?.type !== TOKEN_TYPE.CLOSING_BRACKET) {
                continue
            }

            yielded = true
            const consumed = tokens.slice(0, tokens.length - rest.length + 1)

            yield [
                new IndexFetch(
                    node,
                    index,
                    node.tokens.concat(consumed),
                    new Expression(']', [rest[0]]),
                ),
                rest.slice(1),
            ]
        }

        // 값 뒤의 대괄호는 항상 인덱스 접근이다. 닫는 대괄호가 없어 정상
        // 후보가 하나도 없을 때만 실패 복구 후보를 내보낸다. 읽을 수 있는
        // 인덱스 값까지 읽은 불완전 인덱스 노드를 만들고 남은 토큰을
        // 돌려줘 뒤 파싱이 이어지게 한다.
        if (yielded) {
            return
        }

        const first = parse(tokens.slice(1)).next()

        if (first.done) {
            // 대괄호는 시작됐지만 인덱스 값이 하나도 없다. 빈 인덱스로
            // 복구한다.
            const emptyIndex = new EmptyEvaluable(scope)
            emptyIndex.part = '인덱스가'
            emptyIndex.assist = ' 대괄호 안에 가져올 값을 적어주세요.'

            const afterOpen = tokens.slice(1)

            if (afterOpen[0]?.type === TOKEN_TYPE.CLOSING_BRACKET) {
                const consumed = tokens.slice(0, 2)
                emptyIndex.tokens = consumed

                yield [
                    new IndexFetch(
                        node,
                        emptyIndex,
                        node.tokens.concat(consumed),
                        new Expression(']', [afterOpen[0]]),
                    ),
                    afterOpen.slice(1),
                ]
                return
            }

            emptyIndex.tokens = tokens

            yield [
                new IndexFetch(
                    node,
                    emptyIndex,
                    node.tokens.concat(tokens),
                    null,
                ),
                [],
            ]
            return
        }

        const [index, rest] = first.value
        const consumed = tokens.slice(0, tokens.length - rest.length)

        yield [
            new IndexFetch(node, index, node.tokens.concat(consumed), null),
            rest,
        ]
    },
}
