import type {
    Token,
    StatementObject,
    LineFetcher,
    EvaluableObject,
    Scope,
    Block,
} from '@dalbit-yaksok/core'

export type Brand<K, T> = K & { __brand: T }

export interface TokenLine {
    level: number
    validTokens: Token[]
    rawRange: [number, number]
}

export interface FactoryParsers {
    statement: (lines: TokenLine[], scope?: Scope) => Block
    value: (tokens: Token[]) => EvaluableObject
}

export type RDFactory = (
    next: LineFetcher<true>,
    parse: FactoryParsers,
    scope: Scope,
) => FactoryResult | null

export interface RDRule {
    name: string
    description?: string
    factory: RDFactory
}

export const UserDefinedRDRule = Symbol('UserDefinedRDRule')

export interface FactoryResult {
    instance: StatementObject
    consumed: LineFetcher
    scope?: Scope
}

export interface RuleList {
    statement: RDRule[]
}
