import { RunFrame, Scope, Token, YaksokError } from '@dalbit-yaksok/core'

export const Statement = Symbol('Statement')

export interface StatementCapability {
    execute: (runFrame: RunFrame) => Promise<void>
}

export interface StatementObject {
    readonly [Statement]: StatementCapability
    scope: Scope

    validate(): YaksokError[]
    execute(runFrame: RunFrame): Promise<void>

    tokens: Token[]
    parsingErrors: YaksokError[]
}

export function isStatement(value: unknown): value is StatementObject {
    return typeof value === 'object' && value !== null && Statement in value
}

export async function executeStatement(
    node: StatementObject,
    runFrame: RunFrame,
): Promise<void> {
    return node[Statement].execute(runFrame)
}
