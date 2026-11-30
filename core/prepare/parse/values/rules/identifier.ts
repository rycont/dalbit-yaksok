import { Identifier, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { matchSlotPattern } from '../match-pattern'
import { StartingTokenParser } from '../rule'
import { splitIdentifierToken } from '../split-identifiers'

export const identifierStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    *parse(tokens, scope) {
        const token = tokens[0]

        // 패턴 전체가 맞는 슬롯을 안쪽 스코프부터 찾는다. 변수는 이름
        // 하나짜리 패턴이라 토큰 하나가 맞고, 인자 없는 약속도 같은
        // 길이의 패턴이면 여기서 맞는다. 같은 이름은 안쪽 슬롯이 바깥을
        // 가리므로 처음 맞은 것만보낸다.
        const shadowedNames = new Set<string>()
        let matched = false

        for (const [slotKey, slot, definedScope] of scope.enumerateSlots()) {
            if (!slot.pattern) {
                continue
            }

            // 참조 탐색은 정적 부분으로 시작하는 패턴만 들어온다. 인자로
            // 시작하는 패턴(약속 호출)은 앞의 값을 이어 받는 compound
            // 경로가 담당하며, 여기서 맞추면 값 파서가 같은 토큰으로
            // 재귀한다.
            if (!(slot.pattern[0] instanceof Set)) {
                continue
            }

            if (slot.name !== null && shadowedNames.has(slot.name)) {
                continue
            }

            for (const [, rest] of matchSlotPattern(
                slot.pattern,
                tokens,
                scope,
            )) {
                const consumed = tokens.slice(0, tokens.length - rest.length)

                yield [
                    new Identifier(
                        definedScope,
                        slotKey,
                        token.value,
                        consumed,
                    ),
                    rest,
                ]

                matched = true

                if (slot.name !== null) {
                    shadowedNames.add(slot.name)
                }
            }
        }

        if (matched) {
            return
        }

        // 선언되지 않은 식별자는 이 자리에서 맞는 것이 없으므로, 조사 등
        // 접미 정적 부분을 떼면 맞게 되는 후보를 먼저보낸다. 원래 토큰
        // 후보는 마지막에 유지한다.
        for (const [head, suffix] of splitIdentifierToken(token, scope)) {
            const [headKey, headScope] = scope.findSlot(head.value)

            yield [
                new Identifier(headScope, headKey, head.value, [head]),
                [suffix].concat(tokens.slice(1)),
            ]
        }

        yield [
            new Identifier(scope, null, token.value, [token]),
            tokens.slice(1),
        ]
    },
}
