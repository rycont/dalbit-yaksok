import { TOKEN_TYPE } from '@dalbit-yaksok/core'
import type {
    ComposingTokenParser,
    StartingTokenParser,
    ValueCapability,
} from '@dalbit-yaksok/core'
import { enumerateCallableSlots, matchCallPattern } from './match.ts'

// 정적 부분으로 시작하는 호출 패턴은 여기서 진입한다. 인자로 시작하는
// 패턴은 아래 compound가 앞의 값을 첫 인자로 삼아 이어붙인다.
export const callStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    *parse(tokens, scope) {
        for (const slot of enumerateCallableSlots(scope)) {
            const firstPart = slot.pattern[0]

            if (firstPart instanceof Set && firstPart.has(tokens[0].value)) {
                yield* matchCallPattern(slot, tokens, scope)
            }
        }
    },
}

// 앞의 값 뒤에는 다음 인자를 시작하는 어떤 값 토큰이든 올 수 있으므로,
// 값을 시작할 수 있는 모든 토큰 타입에 등록한다.
const CONTINUATION_TOKEN_TYPES: TOKEN_TYPE[] = [
    TOKEN_TYPE.IDENTIFIER,
    TOKEN_TYPE.NUMBER,
    TOKEN_TYPE.OPENING_PARENTHESIS,
    TOKEN_TYPE.OPENING_BRACKET,
    TOKEN_TYPE.OPENING_BRACE,
    TOKEN_TYPE.SINGLE_QUOTE,
    TOKEN_TYPE.DOUBLE_QUOTE,
    TOKEN_TYPE.UNKNOWN,
]

function createCallContinuationCompound(
    tokenType: TOKEN_TYPE,
): ComposingTokenParser {
    return {
        tokenType,
        *parse(node, tokens, scope) {
            for (const slot of enumerateCallableSlots(scope)) {
                if (slot.pattern.length < 2) {
                    continue
                }

                if (slot.pattern[0] instanceof Set) {
                    continue
                }

                yield* matchCallPattern(slot, tokens, scope, node)
            }
        },
    }
}

export const callContinuationCompounds: ComposingTokenParser[] =
    CONTINUATION_TOKEN_TYPES.map(createCallContinuationCompound)

export const functionValueCapability: ValueCapability = {
    starters: [callStarter],
    compounds: callContinuationCompounds,
}
