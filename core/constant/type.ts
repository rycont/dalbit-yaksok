import type {
    Token,
    Statement,
    LineFetcher,
    Evaluable,
    Scope,
    Block,
} from '@dalbit-yaksok/core'

export type Brand<K, T> = K & { __brand: T }

export interface TokenLine {
    level: number
    validTokens: readonly Token[]
    rawRange: [number, number]
}

export interface FactoryParsers {
    statement: (lines: TokenLine[], scope?: Scope) => Block
    value: (tokens: readonly Token[]) => Evaluable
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
    instance: Statement
    consumed: LineFetcher
    scope?: Scope
}

export interface RuleList {
    statement: RDRule[]
}
