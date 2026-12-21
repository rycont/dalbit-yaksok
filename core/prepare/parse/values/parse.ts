import {
    Evaluable,
    BuilderPattern,
    SlotKey,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import {
    ComposingTokenParser,
    StartingTokenParser,
    ValueParseCandidate,
    ValueParseResult,
} from './rule'
import { booleanPatterns } from './rules/boolean'
import { dictStarter } from './rules/dict'
import { emptyStarter } from './rules/empty'
import { indexComposer } from './rules/index'
import { listStarter } from './rules/list'
import { numberStarter } from './rules/number'
import { keywordOperators, operators, prefixNotStarter } from './rules/operator'
import { callComposer, parenthesisStarter } from './rules/parenthesis'
import { stringStarters } from './rules/string'
import { typeCastComposer } from './rules/typecast'
import { typeOfComposer } from './rules/typeof'
import { identifierStarter } from './rules/identifier'

const BUILTIN_STARTERS: StartingTokenParser[] = [
    numberStarter,
    emptyStarter,
    prefixNotStarter,
    ...stringStarters,
    listStarter,
    dictStarter,
    parenthesisStarter,
    identifierStarter,
]
const BUILTIN_COMPOSERS: ComposingTokenParser[] = [
    operators,
    keywordOperators,
    indexComposer,
    callComposer,
    typeCastComposer,
    typeOfComposer,
]

export function* parseValue(
    externalBuilders: readonly BuilderPattern[],
    tokens: readonly Token[],
    extraStarters: readonly StartingTokenParser[] = [],
    sequence?: ComposingTokenParser['sequence'],
): ValueParseResult {
    const firstToken = tokens[0]

    if (!firstToken) {
        return
    }

    const builders = [...externalBuilders, ...booleanPatterns]

    const {
        symbol: buildersWithStartingValue = [],
        object: buildersWithStartingName = [],
    } = Object.groupBy(builders, (b) => typeof b.pattern[0])

    const startingPatternCandidates = parseBuildPattern(
        0,
        buildersWithStartingName,
        tokens,
        function* (parsingTokens) {
            yield* parseValue(
                externalBuilders,
                parsingTokens,
                extraStarters,
                sequence,
            )
        },
    )

    const patternCandidates = startingPatternCandidates.flatMap(
        (candidate): ValueParseCandidate[] => {
            const node = candidatePatternToValue(tokens, candidate)

            if (node) {
                return [[node, candidate.rest]]
            }

            return []
        },
    )

    const starterCandidates = BUILTIN_STARTERS.concat(extraStarters)
        .values()
        .flatMap((starter) => {
            if (starter.tokenType !== firstToken.type) {
                return []
            }

            if (starter.value && !starter.value.has(firstToken.value)) {
                return []
            }

            const startingCandidates = starter.parse(tokens, (parsingTokens) =>
                parseValue(externalBuilders, parsingTokens, extraStarters),
            )

            return startingCandidates
        })

    for (const candidate of concat(patternCandidates, starterCandidates)) {
        yield* parseComposer(
            buildersWithStartingValue,
            candidate[1],
            candidate[0],
            (parsingTokens, sequence) =>
                parseValue(
                    externalBuilders,
                    parsingTokens,
                    extraStarters,
                    sequence,
                ),
            sequence,
        )

        yield candidate
    }
}

interface PatternCandidate {
    builder: BuilderPattern
    args: readonly [SlotKey, Evaluable][]
    rest: readonly Token[]
}

function candidatePatternToValue(
    tokens: readonly Token[],
    candidate: PatternCandidate,
): Evaluable | null {
    const consumed = tokens.slice(0, tokens.length - candidate.rest.length)
    const node = candidate.builder.build(new Map(candidate.args), consumed)

    return node
}

function* concat<T>(i1: Iterable<T>, i2: Iterable<T>): Generator<T> {
    yield* i1
    yield* i2
}

function* parseComposer(
    composingPatterns: BuilderPattern[],
    tokens: readonly Token[],
    parsed: Evaluable,
    parse: (
        tokens: readonly Token[],
        sequence?: ComposingTokenParser['sequence'],
    ) => ValueParseResult,
    sequence?: ComposingTokenParser['sequence'],
): ValueParseResult {
    const [firstToken] = tokens
    if (!firstToken) {
        return
    }

    for (const composer of BUILTIN_COMPOSERS) {
        if (
            composer.sequence !== undefined &&
            (composer.sequence === sequence ||
                parsed instanceof composer.sequence)
        ) {
            continue
        }

        if (composer.tokenType !== firstToken.type) {
            continue
        }

        if (composer.value && !composer.value.has(firstToken.value)) {
            continue
        }

        if (composer.requiresAtomicTarget && parsed.isNonAtomicOperand) {
            continue
        }

        const candidates = composer.parse(parsed, tokens, (parsingTokens) =>
            parse(parsingTokens, composer.sequence),
        )

        for (const candidate of candidates) {
            yield* parseComposer(
                composingPatterns,
                candidate[1],
                candidate[0],
                parse,
            )
            yield candidate
        }
    }

    yield* parseBuildPattern(1, composingPatterns, tokens, (parsingTokens) =>
        parse(parsingTokens, sequence),
    ).flatMap(function* (c): Generator<ValueParseCandidate> {
        const node = candidatePatternToValue(tokens, {
            args: c.args.concat([[c.builder.pattern[0] as SlotKey, parsed]]),
            builder: c.builder,
            rest: c.rest,
        })

        if (!node) {
            return
        }

        yield [node, c.rest]
        yield* parseComposer(composingPatterns, c.rest, node, parse)
    })
}

export function* parseBuildPattern(
    depth: number,
    builders: readonly BuilderPattern[],
    tokens: readonly Token[],
    parse: (tokens: readonly Token[]) => ValueParseResult,
): Generator<PatternCandidate> {
    const currentToken = tokens[0]

    for (const builder of builders) {
        if (builder.pattern.length === depth) {
            yield {
                builder,
                args: [],
                rest: tokens,
            }
        }
    }

    if (!currentToken) {
        return
    }

    const { object: staticParts = [], symbol: valueParts = [] } =
        Object.groupBy(builders, (b) => typeof b.pattern[depth]) as {
            object?: BuilderPattern[]
            symbol?: BuilderPattern[]
        }

    if (currentToken.type === TOKEN_TYPE.IDENTIFIER) {
        const staticName = currentToken.value

        const continualBuilders = staticParts.filter((b) =>
            (b.pattern[depth] as Set<string>).has(staticName),
        )

        if (0 < continualBuilders.length) {
            for (const candidate of parseBuildPattern(
                depth + 1,
                continualBuilders,
                tokens.slice(1),
                parse,
            )) {
                yield {
                    args: candidate.args,
                    builder: candidate.builder,
                    rest: candidate.rest,
                }
            }
        }

        const availableBuildersWithSuffixSize = staticParts
            .values()
            .flatMap((builder) => {
                const nextPart = builder.pattern[depth] as Set<string>

                const uniqueLengths = new Set(
                    nextPart
                        .values()
                        .filter(
                            (s) =>
                                currentToken.value.startsWith(s) &&
                                currentToken.value !== s,
                        )
                        .map((s) => s.length),
                )

                return uniqueLengths.values().map((l) => ({
                    builder,
                    length: l,
                }))
            })

        const lengthMap = Map.groupBy(
            availableBuildersWithSuffixSize,
            (c) => c.length,
        )

        for (const [length, entryValue] of lengthMap) {
            const newTokens: readonly Token[] = [
                {
                    position: currentToken.position,
                    type: TOKEN_TYPE.IDENTIFIER,
                    value: currentToken.value.slice(0, length),
                },
                {
                    position: {
                        line: currentToken.position.line,
                        column: currentToken.position.column + length,
                    },
                    type: TOKEN_TYPE.IDENTIFIER,
                    value: currentToken.value.slice(length),
                },
            ]

            yield* parseBuildPattern(
                depth,
                entryValue.map((b) => b.builder),
                newTokens.concat(tokens.slice(1)),
                parse,
            )
        }
    }
    if (0 < valueParts.length) {
        for (const [node, rest] of parse(tokens)) {
            for (const candidate of parseBuildPattern(
                depth + 1,
                valueParts,
                rest,
                parse,
            )) {
                yield {
                    args: candidate.args.concat([
                        [candidate.builder.pattern[depth] as SlotKey, node],
                    ]),
                    builder: candidate.builder,
                    rest: candidate.rest,
                }
            }
        }
    }
}
