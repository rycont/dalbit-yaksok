import type { Slot } from '@dalbit-yaksok/core'
import { Scope } from './scope'

export const MODULE_SLOT_TYPE = Symbol('module')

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
        moduleScope,
    }
}
