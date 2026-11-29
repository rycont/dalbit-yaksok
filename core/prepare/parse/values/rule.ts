import { Evaluable, Scope, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

export type ValueParseCandidate = [Evaluable, Token[]]
export type ValueParseResult = Generator<ValueParseCandidate, void, unknown>
export type NestedValueParser = (tokens: Token[]) => ValueParseResult

export interface StarterValueParser {
    tokenType: TOKEN_TYPE
    value?: string | string[]
    parse: (
        tokens: Token[],
        scope: Scope,
        parse: NestedValueParser,
    ) => ValueParseResult
}

export interface CompoundValueParser {
    tokenType: TOKEN_TYPE
    value?: string | string[]
    parse: (
        node: Evaluable,
        tokens: Token[],
        scope: Scope,
        parse: NestedValueParser,
    ) => ValueParseResult
}

export function parserMatchesToken(
    parser: { tokenType: TOKEN_TYPE; value?: string | string[] },
    token: Token,
): boolean {
    if (parser.tokenType !== token.type) {
        return false
    }

    if (parser.value === undefined) {
        return true
    }

    if (Array.isArray(parser.value)) {
        return parser.value.includes(token.value)
    }

    return parser.value === token.value
}
