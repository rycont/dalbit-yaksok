import { Evaluable, Scope, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

export type ValueParseCandidate = [Evaluable[], Token[]]
export type ValueParseResult = Generator<ValueParseCandidate, void, unknown>
export type NestedValueParser = (tokens: Token[]) => ValueParseResult

export interface StartingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    parse: (
        tokens: Token[],
        scope: Scope,
        parse: NestedValueParser,
    ) => ValueParseResult
}

export interface ComposingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    parse: (
        nodes: Evaluable[],
        tokens: Token[],
        scope: Scope,
        parse: NestedValueParser,
    ) => ValueParseResult
}
