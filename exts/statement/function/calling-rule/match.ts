import {
    Evaluable,
    Scope,
    Slot,
    Token,
    matchSlotPattern,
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

// Slot.pattern 전체가 맞는지는 core의 matchSlotPattern이 판별하고,
// 맞춰진 인자로 호출 노드를 만드는 일은 패턴을 소유한 슬롯의 invoke가
// 담당한다.
export function* matchCallPattern(
    slot: CallableSlot,
    tokens: Token[],
    scope: Scope,
    leadingArgument?: Evaluable,
): ValueParseResult {
    for (const [matchedNodes, rest] of matchSlotPattern(
        slot.pattern,
        tokens,
        scope,
        leadingArgument,
    )) {
        const consumed = tokens.slice(0, tokens.length - rest.length)
        yield [slot.invoke(scope, matchedNodes, consumed), rest]
    }
}
