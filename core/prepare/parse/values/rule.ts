import { Evaluable, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

export type ValueParseCandidate = [Evaluable, readonly Token[]]
export type ValueParseResult = Generator<ValueParseCandidate, void, unknown>
export type NestedValueParser = (tokens: readonly Token[]) => ValueParseResult

export interface StartingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    parse: (
        tokens: readonly Token[],
        parse: NestedValueParser,
    ) => ValueParseResult
}

export interface ComposingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    requiresAtomicTarget?: boolean
    // A composer owns the whole chain once it has produced this node type.
    sequence?: abstract new (...args: never[]) => Evaluable
    parse: (
        node: Evaluable,
        tokens: readonly Token[],
        parse: NestedValueParser,
    ) => ValueParseResult
}
