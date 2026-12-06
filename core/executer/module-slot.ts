import type { Slot } from '@dalbit-yaksok/core'

export const MODULE_SLOT_TYPE = Symbol('module')

export interface ModuleSlot extends Slot {
    readonly type: typeof MODULE_SLOT_TYPE
    readonly name: string
}

export function createModuleSlot(fileName: string): ModuleSlot {
    return {
        type: MODULE_SLOT_TYPE,
        name: '@' + fileName,
    }
}
