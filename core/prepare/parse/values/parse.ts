import {
    Evaluable,
    BuilderPattern,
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
import { operators } from './rules/operator'

const starters: StartingTokenParser[] = [numberStarter]
const composers: ComposingTokenParser[] = [operators]

export function* parseValue(
    builders: readonly BuilderPattern[],
    tokens: Token[],
    stackedTries = new Map<SlotKey, Token>(),
): ValueParseResult {
    for (const builder of builders) {
        const slotCandidates = parseSlotPattern(
            builder.pattern,
            tokens,
            function* (slotKey, parsingTokens) {
                if (stackedTries.has(slotKey)) {
                    return
                }

                const newTries = new Map(stackedTries)
                newTries.set(slotKey, parsingTokens[0])

                yield* parseValue(builders, parsingTokens, newTries)
            },
        )

        for (const [argsMap, leftTokens] of slotCandidates) {
            const builtEvaluable = builder.build(argsMap)
            yield [builtEvaluable, leftTokens]
        }
    }

    for (const starter of starters) {
        const firstToken = tokens[0]

        if (starter.tokenType !== firstToken.type) {
            continue
        }

        if (starter.value && !starter.value.has(firstToken.value)) {
            continue
        }

        const startingCandidates = starter.parse(tokens, (parsingTokens) =>
            parseValue(builders, parsingTokens),
        )

        for (const candidate of startingCandidates) {
            yield candidate

            const [parsedNode, leftTokens] = candidate

            yield* parseComposer(parsedNode, leftTokens, (parsingTokens) =>
                parseValue(builders, parsingTokens),
            )
        }
    }
}

function* parseComposer(
    parsed: Evaluable,
    tokens: Token[],
    parse: NestedValueParser,
): ValueParseResult {
    for (const composer of composers) {
        const firstToken = tokens[0]

        if (composer.tokenType !== firstToken.type) {
            continue
        }

        if (composer.value && !composer.value.has(firstToken.value)) {
            continue
        }

        const candidates = composer.parse(parsed, tokens, parse)

        for (const candidate of candidates) {
            yield candidate

            const [parsedNode, leftTokens] = candidate
            yield* parseComposer(parsedNode, leftTokens, parse)
        }
    }
}

function* parseSlotPattern(
    pattern: SlotPattern,
    tokens: Token[],
    parse: (slotKey: SlotKey, tokens: Token[]) => ValueParseResult,
): Generator<[Map<SlotKey, Evaluable>, Token[]]> {
    if (pattern.length === 0 || tokens.length === 0) {
        yield [new Map(), tokens]
        return
    }

    const firstPattern = pattern[0]

    if (typeof firstPattern === 'symbol') {
        for (const candidate of parse(firstPattern, tokens)) {
            const [parsed, leftTokens] = candidate

            for (const leftCandidate of parseSlotPattern(
                pattern.slice(1),
                leftTokens,
                parse,
            )) {
                const [argsMap, unparsedTokens] = leftCandidate

                const newArgsMap = new Map(argsMap)
                newArgsMap.set(firstPattern, parsed)

                yield [newArgsMap, unparsedTokens]
            }
        }
    } else if (
        tokens[0].type === TOKEN_TYPE.IDENTIFIER &&
        firstPattern.has(tokens[0].value)
    ) {
        yield* parseSlotPattern(pattern.slice(1), tokens.slice(1), parse)
    }
}
