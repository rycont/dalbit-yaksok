import { Scope, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

// 그대로는 어떤 슬롯과도 맞지 않는 식별자 토큰을, 호출 패턴에서 인자 뒤에
// 오는 정적 부분(조사 등)을 떼어 맞춰보는 후보를 만든다. 머리가 선언된
// 식별자일 때만 쪼개고, 머리가 긴 후보를 먼저 내보낸다.
export function* splitIdentifierToken(
    token: Token,
    scope: Scope,
): Generator<[Token, Token]> {
    if (token.type !== TOKEN_TYPE.IDENTIFIER) {
        return
    }

    const { suffixes, allStatics } = collectSuffixableStatics(scope)

    if (suffixes.size === 0 || allStatics.has(token.value)) {
        return
    }

    const applicable = Array.from(suffixes)
        .filter(
            (suffix) =>
                suffix.length < token.value.length &&
                token.value.endsWith(suffix) &&
                scope.findSlot(token.value.slice(0, -suffix.length))[0] !==
                    null,
        )
        .toSorted((a, b) => a.length - b.length)

    for (const suffix of applicable) {
        yield [
            {
                position: token.position,
                type: token.type,
                value: token.value.slice(0, -suffix.length),
            },
            {
                position: {
                    line: token.position.line,
                    column:
                        token.position.column +
                        token.value.length -
                        suffix.length,
                },
                type: token.type,
                value: suffix,
            },
        ]
    }
}

function collectSuffixableStatics(scope: Scope): {
    suffixes: Set<string>
    allStatics: Set<string>
} {
    const suffixes = new Set<string>()
    const allStatics = new Set<string>()

    for (const current of scope.enumerateParent()) {
        for (const slot of current.slots.values()) {
            const pattern = slot.pattern

            if (!pattern) {
                continue
            }

            for (let i = 0; i < pattern.length; i++) {
                const part = pattern[i]

                if (!(part instanceof Set)) {
                    continue
                }

                for (const name of part) {
                    allStatics.add(name)

                    if (i > 0 && !(pattern[i - 1] instanceof Set)) {
                        suffixes.add(name)
                    }
                }
            }
        }
    }

    return { suffixes, allStatics }
}
