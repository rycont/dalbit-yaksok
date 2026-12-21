import type { Scope, SlotKey } from './scope'

export type SlotPattern = (Set<string> | SlotKey)[]

export interface Slot {
    type: symbol
    name: string | null
}

export const ConstantReference = Symbol('ConstantReference')

export type ConstantReference = {
    [ConstantReference]: { slotKey: SlotKey; scope: Scope }
}

export function isConstantReference<T>(
    thing: T,
): thing is T & ConstantReference {
    return !!(thing as any)[ConstantReference]
}

export const ReferenceSlot = Symbol('ReferenceSlot')

export type ReferenceSlot = {
    [ReferenceSlot]: SlotKey
}

export function hasReferenceSlot<T>(thing: T): thing is T & ReferenceSlot {
    return !!(thing as any)[ReferenceSlot]
}
