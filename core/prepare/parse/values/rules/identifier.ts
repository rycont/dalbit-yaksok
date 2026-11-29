import { Identifier, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { StarterValueParser } from '../rule'
import { splitIdentifierToken } from '../split-identifiers'

export const identifierStarter: StarterValueParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    *parse(tokens, scope) {
        const token = tokens[0]
        const [slotKey, definedScope] = scope.findSlot(token.value)

        if (slotKey !== null) {
            yield [
                new Identifier(definedScope, slotKey, token.value, [token]),
                tokens.slice(1),
            ]
            return
        }

        // 선언되지 않은 식별자는 이 자리에서 맞는 것이 없으므로, 조사 등
        // 접미 정적 부분을 떼면 맞게 되는 후보를 먼저 내보낸다. 원래 토큰
        // 후보는 마지막에 유지한다.
        for (const [head, suffix] of splitIdentifierToken(token, scope)) {
            const [headKey, headScope] = scope.findSlot(head.value)

            yield [
                new Identifier(headScope, headKey, head.value, [head]),
                [suffix].concat(tokens.slice(1)),
            ]
        }

        yield [
            new Identifier(definedScope, slotKey, token.value, [token]),
            tokens.slice(1),
        ]
    },
}
