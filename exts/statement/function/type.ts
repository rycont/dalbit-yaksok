import { Token } from '@dalbit-yaksok/core'

export enum FunctionPartType {
    static,
    parameter,
}

export type FunctionStaticPart = {
    type: FunctionPartType.static
    isSuffix: boolean
    names: Token[]
}

export type FunctionParameterPart = {
    type: FunctionPartType.parameter
    params: ParameterElement[]
}

export type FunctionHeaderPart = FunctionParameterPart | FunctionStaticPart

export interface ParameterElement {
    name: string
    optional: boolean
    tokens: Token[]
}

export interface FunctionSignature {
    readonly functionName: string
    readonly parameterScheme: ParameterElement[]
    readonly headerParts: FunctionHeaderPart[]
}
