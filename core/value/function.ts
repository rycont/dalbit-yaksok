import type { Scope, SlotKey, ValueType } from '@dalbit-yaksok/core'

export const Runnable = Symbol('Runnable')

export interface RunnableCapability {
    readonly run: (args: Map<SlotKey, ValueType>) => Promise<ValueType | void>
    readonly name: string | null
    readonly parameterScope?: Scope
    readonly parameters?: readonly SlotKey[]
}

export interface RunnableObject {
    readonly [Runnable]: RunnableCapability
}

export function isRunnable<T>(value: T): value is T & RunnableObject {
    return typeof value === 'object' && value !== null && Runnable in value
}
