import type { Scope, Slot } from '@dalbit-yaksok/core'

export const MODULE_SLOT_TYPE = Symbol('module')

// 실행이 끝난 파일을 전역 스코프에 등록하는 슬롯이다. 이름은 '@파일이름'
// 형태라 일반 식별자와 충돌하지 않는다. 파싱 시점에 멘션 뒤의 코드를
// 맞춰 볼 수 있도록 모듈의 루트 스코프를 함께 가진다.
export interface ModuleSlot extends Slot {
    readonly type: typeof MODULE_SLOT_TYPE
    readonly name: string
    readonly moduleScope: Scope
}

export function createModuleSlot(
    fileName: string,
    moduleScope: Scope,
): ModuleSlot {
    return {
        type: MODULE_SLOT_TYPE,
        name: '@' + fileName,
        pattern: null,
        moduleScope,
    }
}

export function isModuleSlot(slot: Slot): slot is ModuleSlot {
    return slot.type === MODULE_SLOT_TYPE
}
