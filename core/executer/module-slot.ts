import type { Evaluable, Slot, SlotKey } from '@dalbit-yaksok/core'
import { Scope } from './scope'
import { Buildable } from './slot'
import { Mention } from '../node/mention'

export const MODULE_SLOT_TYPE = Symbol('module')

// 실행이 끝난 파일을 전역 스코프에 등록하는 슬롯이다. 이름은 '@파일이름'
// 형태라 일반 식별자와 충돌하지 않는다. 패턴은 멘션 토큰 하나와 뒤따르는
// 값 하나다. 뒤의 값은 모듈의 루트 스코프와 호출한 쪽 스코프를 합성한
// 스코프에서 맞춘다(argScope). 인자가 호출한 쪽에서 평가되어야 하기
// 때문이다.
export interface ModuleSlot extends Slot {
    readonly type: typeof MODULE_SLOT_TYPE
    readonly name: string
    readonly moduleScope: Scope
}

export function createModuleSlot(
    fileName: string,
    moduleScope: Scope,
): ModuleSlot {
    const mentionArgument = Symbol('mention-argument') as SlotKey

    return {
        type: MODULE_SLOT_TYPE,
        name: '@' + fileName,
        pattern: [new Set(['@' + fileName]), mentionArgument],
        argScope(scope: Scope): Scope {
            const mergedScope = new Scope({ parent: scope })
            mergedScope.slots = new Map(moduleScope.slots)

            return mergedScope
        },
        moduleScope,
    }
}

// 슬롯을 전역 스코프에 등록한 뒤 호출한다. 맞춰진 값을 멘션 노드로 싸는
// 빌더를 단다.
export function attachMentionBuilder(
    slot: Slot,
    slotKey: SlotKey,
    fileName: string,
): void {
    slot[Buildable] = (valueMap) => {
        const instance = [...(valueMap?.values() ?? [])][0] as Evaluable

        return new Mention(fileName, instance, slotKey, [])
    }
}

export function isModuleSlot(slot: Slot): slot is ModuleSlot {
    return slot.type === MODULE_SLOT_TYPE
}
