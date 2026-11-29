import {
    Evaluable,
    Identifier,
    Node,
    Scope,
    Slot,
    Token,
    TOKEN_TYPE,
    parseValue,
} from '@dalbit-yaksok/core'
import type { ValueParseResult } from '@dalbit-yaksok/core'
import type { FunctionSlot } from '../slot.ts'

type CallableSlot = FunctionSlot & {
    pattern: NonNullable<Slot['pattern']>
    invoke: NonNullable<FunctionSlot['invoke']>
}

function isCallableSlot(slot: Slot): slot is CallableSlot {
    return (
        slot.pattern !== null &&
        typeof (slot as FunctionSlot).invoke === 'function'
    )
}

export function* enumerateCallableSlots(scope: Scope): Generator<CallableSlot> {
    for (const current of scope.enumerateParent()) {
        for (const slot of current.slots.values()) {
            if (isCallableSlot(slot)) {
                yield slot
            }
        }
    }
}

// Slot.pattern을 재귀적으로 따라가며 인자 후보를 맞춘다. 인자 자리는 값
// 파서가 내보내는 모든 후보를 시도하고, 정적 부분은 해당 식별자 토큰과
// 맞을 때만 진행한다. 맞춰진 인자로 호출 노드를 만드는 일은 패턴을
// 소유한 슬롯의 invoke가 담당한다.
export function* matchCallPattern(
    slot: CallableSlot,
    tokens: Token[],
    scope: Scope,
    leadingArgument?: Evaluable,
): ValueParseResult {
    const pattern = slot.pattern
    const matchedNodes: (Node | null)[] = Array(pattern.length).fill(null)

    if (leadingArgument) {
        matchedNodes[0] = leadingArgument
    }

    const startIndex = leadingArgument ? 1 : 0

    for (const rest of matchPart(startIndex, tokens)) {
        const consumed = tokens.slice(0, tokens.length - rest.length)
        yield [slot.invoke(scope, matchedNodes as Node[], consumed), rest]
    }

    function* matchPart(partIndex: number, rest: Token[]): Generator<Token[]> {
        if (partIndex >= pattern.length) {
            yield rest
            return
        }

        const part = pattern[partIndex]

        if (part instanceof Set) {
            const token = rest[0]

            if (
                token &&
                token.type === TOKEN_TYPE.IDENTIFIER &&
                part.has(token.value)
            ) {
                matchedNodes[partIndex] = new Identifier(
                    scope,
                    null,
                    token.value,
                    [token],
                )
                yield* matchPart(partIndex + 1, rest.slice(1))
                matchedNodes[partIndex] = null
            }

            return
        }

        for (const [argument, argumentRest] of parseValue(rest, scope)) {
            // 토큰을 하나도 소비하지 않은 후보는 무한 재귀를 막기 위해
            // 건너뛴다. 식별자 분리는 토큰 하나를 둘로 나누므로 수는
            // 그대로지만 진전한 후보다.
            if (
                argumentRest.length === rest.length &&
                argumentRest[0] === rest[0]
            ) {
                continue
            }

            matchedNodes[partIndex] = argument
            yield* matchPart(partIndex + 1, argumentRest)
            matchedNodes[partIndex] = null
        }
    }
}
