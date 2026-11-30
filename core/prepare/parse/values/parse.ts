import {
    Evaluable,
    Scope,
    Slot,
    SlotKey,
    SlotPattern,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import {
    ComposingTokenParser,
    NestedValueParser,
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

export function* parseValue(scope: Scope, tokens: Token[]) {
    const buildableSlots = scope
        .enumerateParent()
        .flatMap((s) => s.slots.values())
        .filter((s) => s.pattern && isBuildable(s))
        .toArray()
        .toSorted((a, b) => b.pattern.length - a.pattern.length)

    yield* parseValueWithSlots(tokens, buildableSlots, new Set())
}

function* parseValueWithSlots(
    tokens: Token[],
    slots: Slot[],
    bannedSlot: Set<Slot>,
): ValueParseResult {
    for (const slot of slots) {
        if (bannedSlot.has(slot)) {
            continue
        }

        const valueCandidates = parseTokensFromPattern(
            tokens,
            slot.pattern,
            0,
            (parsingTokens, patternIndex) => {
                const newBannedSlot =
                    patternIndex === 0
                        ? new Set([...bannedSlot, slot])
                        : bannedSlot

                return parseValueWithSlots(parsingTokens, slots, newBannedSlot)
            },
        )

        for (const candidate of valueCandidates) {
            const [valueMap, leftTokens] = candidate

            const evaluable = slot[Buildable].build(valueMap)
            yield [evaluable, leftTokens]
        }
    }

    yield* parseEvaluable(tokens, (parsingTokens) =>
        parseValueWithSlots(parsingTokens, slots, new Set()),
    )
}

function* parseTokensFromPattern(
    tokens: Token[],
    pattern: SlotPattern,
    patternIndex: number,
    parse: (tokens: Token[], patternIndex: number) => ValueParseResult,
): Generator<[Map<SlotKey, Evaluable>, Token[]]> {
    if (tokens.length !== 0 || patternIndex === pattern.length) {
        return [new Map(), tokens]
    }

    const firstToken = tokens[0]
    const firstUnit = pattern[patternIndex]

    if (typeof firstUnit === 'symbol') {
        for (const candidate of parse(tokens, patternIndex)) {
            const [parsedEvaluable, leftTokens] = candidate
            for (const followingCandidate of parseTokensFromPattern(
                leftTokens,
                pattern,
                patternIndex + 1,
                parse,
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
                tokens.slice(1),
                pattern,
                patternIndex + 1,
                parse,
            )
        }
    }
}

function* parseEvaluable(
    tokens: Token[],
    parse: NestedValueParser,
): ValueParseResult {
    const startingToken = tokens[0]

    for (const starter of starters.values()) {
        if (starter.tokenType !== startingToken.type) {
            continue
        }

        if (starter.value && !starter.value.has(startingToken.value)) {
            continue
        }

        const startingCandidates = starter.parse(tokens, parse)

        for (const [parsedEvaluable, leftTokens] of startingCandidates) {
            yield [parsedEvaluable, leftTokens]
            yield* parseCompounds(parsedEvaluable, leftTokens, parse)
        }
    }
}

function* parseCompounds(
    node: Evaluable,
    tokens: Token[],
    parse: NestedValueParser,
): ValueParseResult {
    const startingToken = tokens[0]

    for (const compound of composers.values()) {
        if (compound.tokenType !== startingToken.type) {
            continue
        }

        if (compound.value && !compound.value.has(startingToken.value)) {
            continue
        }

        const candidates = compound.parse(node, tokens, parse)

        yield* candidates
    }
}
