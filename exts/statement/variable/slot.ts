import { Slot } from '@dalbit-yaksok/core'

const VARIABLE_SLOT_TYPE = Symbol('variable')

export function createVariableSlot(name: string): Slot {
    return {
        type: VARIABLE_SLOT_TYPE,
        name,
        // 변수는 이름 하나짜리 패턴을 가진다. 약속 호출과 같은 패턴
        // 기반 탐색으로 찾고, 맞은 뒤 참조 노드를 만드는 쪽만 다르다.
        pattern: [new Set([name])],
    }
}
