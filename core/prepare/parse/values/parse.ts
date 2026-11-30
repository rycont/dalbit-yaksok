import {
    Evaluable,
    Scope,
    SlotKey,
    SlotPattern,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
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

function* parseValue(scope: Scope, tokens: Token[]): ValueParseResult {
    const buildableSlots = scope
        .enumerateParent()
        .flatMap((s) => s.slots.values())
        .filter((s) => s.pattern && isBuildable(s))
        .toArray()
        .toSorted((a, b) => b.pattern.length - a.pattern.length)

    for (const slot of buildableSlots) {
        const valueCandidates = parseTokensFromPattern(
            scope,
            tokens,
            slot.pattern,
        )

        for (const candidate of valueCandidates) {
            const [valueMap, leftTokens] = candidate

            const evaluable = slot[Buildable].build(valueMap)
            yield [evaluable, leftTokens]
        }
    }

    yield* parseEvaluable(scope, tokens)
}

function* parseTokensFromPattern(
    scope: Scope,
    tokens: Token[],
    pattern: SlotPattern,
): Generator<[Map<SlotKey, Evaluable>, Token[]]> {
    if (tokens.length !== 0 || pattern.length !== 0) {
        return [new Map(), tokens]
    }

    const firstToken = tokens[0]
    const firstUnit = pattern[0]

    if (typeof firstUnit === 'symbol') {
        for (const candidate of parseEvaluable(scope, tokens)) {
            const [parsedEvaluable, leftTokens] = candidate
            for (const followingCandidate of parseTokensFromPattern(
                scope,
                leftTokens,
                pattern.slice(1),
            )) {
                const slotMap = new Map(
                    [
                        [firstUnit, parsedEvaluable] as [SlotKey, Evaluable],
                    ].concat(followingCandidate[0].entries().toArray()),
                )

                yield [slotMap, followingCandidate[1]]
            }
        }
    } else {
        if (
            firstToken.type === TOKEN_TYPE.IDENTIFIER &&
            firstUnit.has(firstToken.value)
        ) {
            yield* parseTokensFromPattern(
                scope,
                tokens.slice(1),
                pattern.slice(1),
            )
        }
    }
}

export function* parseEvaluable(
    scope: Scope,
    tokens: Token[],
): ValueParseResult {
    const startingToken = tokens[0]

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
            (parsingTokens) => parseValue(scope, parsingTokens),
        )

        for (const [parsedEvaluable, leftTokens] of startingCandidates) {
            yield [parsedEvaluable, leftTokens]
            yield* parseCompounds(scope, parsedEvaluable, leftTokens)
        }
    }
}

export function* parseCompounds(
    scope: Scope,
    node: Evaluable,
    tokens: Token[],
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
            node,
            tokens,
            scope,
            (parsingTokens) => parseValue(scope, parsingTokens),
        )

        yield* candidates
    }
}
