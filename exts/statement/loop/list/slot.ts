import { Slot } from '@dalbit-yaksok/core'

export const INDICATOR_SLOT_TYPE = Symbol('INDICATOR')

export function createItemIndicatorSlot(name: string): Slot {
    return {
        type: INDICATOR_SLOT_TYPE,
        name,
        // 반복 지시 변수도 이름 하나짜리 패턴으로 찾는다. 참조 빌더는
        // 등록 시점에 attachReferenceBuilder가 단다.
        pattern: [new Set([name])],
    }
}
