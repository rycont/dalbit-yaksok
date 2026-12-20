import type { Scope, Slot, SlotKey } from '@dalbit-yaksok/core'

export const FUNCTION_SLOT_TYPE = Symbol('function')

export interface FunctionSlot extends Slot {
    readonly type: typeof FUNCTION_SLOT_TYPE
    readonly name: string
    readonly parameterScope: Scope
    readonly parameters: readonly SlotKey[]
}

export function createFunctionSlot(
    name: string,
    parameterScope: Scope,
    parameters: readonly SlotKey[],
): FunctionSlot {
    return {
        type: FUNCTION_SLOT_TYPE,
        name: name,
        parameterScope,
        parameters,
    }
}

export function isFunctionSlot(slot: Slot): slot is FunctionSlot {
    return slot.type === FUNCTION_SLOT_TYPE
}

export const PARAMETER_SLOT_TYPE = Symbol('parameter')

export interface ParameterSlot {
    readonly type: typeof PARAMETER_SLOT_TYPE
    readonly name: string
    readonly optional?: boolean
}

export function createParameterSlot(
    name: string,
    optional?: boolean,
): ParameterSlot & Slot {
    return {
        type: PARAMETER_SLOT_TYPE,
        optional,
        name,
    }
}

export function getParameterSlot(
    scope: Scope | undefined,
    key: SlotKey,
): Slot & ParameterSlot {
    const slot = scope?.slots.get(key)
    if (slot?.type !== PARAMETER_SLOT_TYPE || slot.name === null) {
        throw new Error('Parameter key does not reference a parameter slot')
    }
    return slot as Slot & ParameterSlot
}

export const PARAMETER_GROUP_SLOT_TYPE = Symbol('parameterGroup')

export interface ParameterGroupSlot extends Slot {
    readonly type: typeof PARAMETER_GROUP_SLOT_TYPE
    readonly name: null
    readonly members: readonly SlotKey[]
}

export function isParameterGroupSlot(
    slot: Slot | undefined,
): slot is ParameterGroupSlot {
    return slot?.type === PARAMETER_GROUP_SLOT_TYPE
}

export const CALLBACK_FUNCTION_SLOT_TYPE = Symbol('callbackFunction')

export interface CallbackFunctionSlot extends Slot {
    readonly type: typeof CALLBACK_FUNCTION_SLOT_TYPE
}

export function createCallbackFunctionSlot(): CallbackFunctionSlot {
    return {
        type: CALLBACK_FUNCTION_SLOT_TYPE,
        name: null,
    }
}
