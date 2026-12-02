import type { SlotKey } from './scope'

export type SlotPattern = (Set<string> | SlotKey)[]

export interface Slot {
    type: symbol
    name: string | null
}

export const ReferenceSlot = Symbol('ReferenceSlot')

export type ReferenceSlot = {
    [ReferenceSlot]: SlotKey
}

export function hasReferenceSlot<T>(thing: T): thing is T & ReferenceSlot {
    return !!(thing as any)[ReferenceSlot]
}
