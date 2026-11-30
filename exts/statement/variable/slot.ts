import {
    Buildable,
    Identifier,
    Scope,
    Slot,
    SlotKey,
} from '@dalbit-yaksok/core'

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

// 슬롯을 스코프에 등록한 뒤, 등록된 스코프와 키를 닫아 참조 노드를 만드는
// 빌더를 단다. 소비된 토큰은 탐색기가 노드에 채운다.
export function attachReferenceBuilder(
    slot: Slot,
    scope: Scope,
    slotKey: SlotKey,
    name: string,
): void {
    slot[Buildable] = () => new Identifier(scope, slotKey, name, [])
}
