import { Evaluable, Scope, Token } from '@dalbit-yaksok/core'
import {
    ComposingTokenParser,
    StartingTokenParser,
    ValueParseResult,
} from './rule'
import { numberStarter } from './rules/number'
import { stringStarters } from './rules/string'
import { literalStarters } from './rules/literal'
import { identifierStarter } from './rules/identifier'
import { parenthesisStarter } from './rules/parenthesis'
import { listStarter } from './rules/list'
import { dictStarter } from './rules/dict'
import { notStarter, operatorCompounds } from './rules/operator'
import { indexCompound } from './rules/index'
import { mentionStarter } from './rules/mention'

export * from './rule'

const starters: StartingTokenParser[] = [
    mentionStarter,
    numberStarter,
    ...stringStarters,
    ...literalStarters,
    identifierStarter,
    parenthesisStarter,
    listStarter,
    dictStarter,
    notStarter,
]

const composers: ComposingTokenParser[] = [indexCompound, ...operatorCompounds]

export function* parseValue(
    tokens: Token[],
    scope: Scope,
    nodes: Evaluable[] = [],
): ValueParseResult {
    const startingToken = tokens[0]

    if (nodes.length) {
        yield* parseCompounds(tokens, scope, nodes)
    }

    for (const starter of starters.values()) {
        if (starter.tokenType !== startingToken.type) {
            continue
        }

        if (starter.value && !starter.value.has(startingToken.value)) {
            continue
        }

        const startingCandidates = starter.parse(
            tokens,
            scope,
            (parsingTokens) => parseValue(parsingTokens, scope),
        )

        for (const [parsedEvaluable, leftTokens] of startingCandidates) {
            const nodesAfterParse = nodes.concat(parsedEvaluable)

            yield [nodesAfterParse, leftTokens]
            yield* parseValue(leftTokens, scope, nodesAfterParse)
        }
    }
}

export function* parseCompounds(
    tokens: Token[],
    scope: Scope,
    nodes: Evaluable[],
): ValueParseResult {
    const startingToken = tokens[0]

    for (const compound of composers.values()) {
        if (compound.tokenType !== startingToken.type) {
            continue
        }

        if (compound.value && !compound.value.has(startingToken.value)) {
            continue
        }

        const candidates = compound.parse(
            nodes,
            tokens,
            scope,
            (parsingTokens) => parseValue(parsingTokens, scope),
        )

        for (const [parsedNode, leftTokens] of candidates) {
            yield [parsedNode, leftTokens]
            yield* parseValue(leftTokens, scope, parsedNode)
        }
    }
}
