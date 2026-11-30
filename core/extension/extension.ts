import type {
    ValueType,
    RDRule,
    RunFrame,
    StartingTokenParser,
    ComposingTokenParser,
} from '@dalbit-yaksok/core'

export enum CapabilityType {
    FFI = 'FFI',
    Statement = 'Grammer',
    Value = 'Value',
    File = 'File',
}

interface Capability {
    [CapabilityType.FFI]?: FFICapability[]
    [CapabilityType.Statement]?: StatementCapability
    [CapabilityType.Value]?: ValueCapability
    [CapabilityType.File]?: FileCapability
}

type Promisable<T> = T | Promise<T>

export interface FFICapability {
    runtimeId: string
    run: (
        code: string,
        args: Map<string, ValueType>,
        callerFrame: RunFrame,
    ) => Promisable<ValueType>
}

export type StatementCapability = RDRule[]

export interface ValueCapability {
    starters?: StartingTokenParser[]
    compounds?: ComposingTokenParser[]
}

export type FileCapability = {
    fileName: string
    code: string
    baseScope?: boolean
}[]

export interface Extension {
    capabilties: Capability
}
