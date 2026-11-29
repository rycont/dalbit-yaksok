import { Evaluable, Node, Scope, Token, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { stringParser } from './rules/string'
import { CompoundValueParser, StarterValueParser } from './rule'

const starters = new Map([stringParser].map((s) => [s.tokenType, s.parse]))
const compoundParsers: Map<TOKEN_TYPE, CompoundValueParser['parse']> = new Map()

export function* parseValue(
    tokens: Token[],
    scope: Scope,
): Generator<[Evaluable, Token[]]> {
    const parsedCandidates = starters.get(tokens[0].type)!(tokens, scope, (t) =>
        parseValue(t, scope),
    )

    for (const [parsedNode, leftTokens] of parsedCandidates) {
        yield [parsedNode, leftTokens]
        yield* parseLeftTokens(parsedNode, leftTokens, scope)
    }

    return
}

function* parseLeftTokens(
    parsedNode: Evaluable,
    tokens: Token[],
    scope: Scope,
): Generator<[Evaluable, Token[]]> {
    const candidates = compoundParsers.get(tokens[0].type)!(
        parsedNode,
        tokens,
        scope,
        (t) => parseValue(t, scope),
    )

    for (const [parsedNode, leftTokens] of candidates) {
        yield [parsedNode, leftTokens]
        yield* parseLeftTokens(parsedNode, leftTokens, scope)
    }
}
