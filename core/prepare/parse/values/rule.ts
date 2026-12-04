import { EvaluableObject, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

export type ValueParseCandidate = [EvaluableObject, Token[]]
export type ValueParseResult = Generator<ValueParseCandidate, void, unknown>
export type NestedValueParser = (tokens: Token[]) => ValueParseResult

export interface StartingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    parse: (tokens: Token[], parse: NestedValueParser) => ValueParseResult
}

export interface ComposingTokenParser {
    tokenType: TOKEN_TYPE
    value?: Set<string>
    sequential?: boolean
    parse: (
        node: EvaluableObject,
        tokens: Token[],
        parse: NestedValueParser,
    ) => ValueParseResult
}
