import { Evaluable, Node, Scope, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'

export interface StarterValueParser {
    tokenType: TOKEN_TYPE
    parse: (
        tokens: Token[],
        scope: Scope,
        parse: (tokens: Token[]) => Generator<[Evaluable, Token[]]>,
    ) => Generator<[Evaluable, Token[]]>
}

export interface CompoundValueParser {
    tokenType: TOKEN_TYPE
    parse: (
        node: Evaluable,
        tokens: Token[],
        scope: Scope,
        parse: (tokens: Token[]) => Generator<[Evaluable, Token[]]>,
    ) => Generator<[Evaluable, Token[]]>
}
