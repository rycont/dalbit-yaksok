import {
    EvaluableObject,
    BuilderPattern,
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

const starters: StartingTokenParser[] = [
    numberStarter,
    emptyStarter,
    prefixNotStarter,
    ...stringStarters,
    listStarter,
    dictStarter,
    parenthesisStarter,
    identifierStarter,
]
const composers: ComposingTokenParser[] = [
    operators,
    keywordOperators,
    indexComposer,
    callComposer,
    typeCastComposer,
    typeOfComposer,
]

export function* parseValue(
    builders: readonly BuilderPattern[],
    tokens: Token[],
    extraStarters: readonly StartingTokenParser[] = [],
    stackedTries = new Map<SlotKey, Token>(),
    sequence?: ComposingTokenParser['sequence'],
): ValueParseResult {
    const firstToken = tokens[0]

    if (!firstToken) {
        return
    }

    for (const builder of [...builders, ...booleanPatterns]) {
        const slotCandidates = parseBuildPattern(
            builder.pattern,
            tokens,
            function* (slotKey, parsingTokens) {
                if (stackedTries.has(slotKey)) {
                    return
                }

                const newTries = new Map(stackedTries)
                newTries.set(slotKey, parsingTokens[0])

                yield* parseValue(
                    builders,
                    parsingTokens,
                    extraStarters,
                    newTries,
                )
            },
        )

        for (const [argsMap, leftTokens] of slotCandidates) {
            const consumed = tokens.slice(0, tokens.length - leftTokens.length)
            const node = builder.build(argsMap, consumed)
            if (node === null) {
                continue
            }
            yield* parseComposer(node, leftTokens)
            yield [node, leftTokens]
        }
    }

    for (const starter of [...starters, ...extraStarters]) {
        if (starter.tokenType !== firstToken.type) {
            continue
        }

        if (starter.value && !starter.value.has(firstToken.value)) {
            continue
        }

        const startingCandidates = starter.parse(tokens, (parsingTokens) =>
            parseValue(builders, parsingTokens, extraStarters, stackedTries),
        )

        for (const candidate of startingCandidates) {
            yield* parseComposer(...candidate)
            yield candidate
        }
    }

    function* parseComposer(
        parsed: EvaluableObject,
        tokens: Token[],
    ): ValueParseResult {
        const [firstToken] = tokens
        if (!firstToken) {
            return
        }

        for (const composer of composers) {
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
                parseValue(
                    builders,
                    parsingTokens,
                    extraStarters,
                    stackedTries,
                    composer.sequence,
                ),
            )

            for (const candidate of candidates) {
                yield* parseComposer(...candidate)
                yield candidate
            }
        }
    }
}

export function* parseBuildPattern(
    pattern: SlotPattern,
    tokens: Token[],
    parse: (slotKey: SlotKey, tokens: Token[]) => ValueParseResult,
): Generator<[Map<SlotKey, EvaluableObject>, Token[]]> {
    if (pattern.length === 0) {
        yield [new Map(), tokens]
        return
    }
    if (tokens.length === 0) {
        return
    }

    const firstPattern = pattern[0]

    if (typeof firstPattern === 'symbol') {
        for (const candidate of parse(firstPattern, tokens)) {
            const [parsed, leftTokens] = candidate

            for (const leftCandidate of parseBuildPattern(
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
    } else {
        const [token, ...rest] = tokens
        if (token.type !== TOKEN_TYPE.IDENTIFIER) {
            return
        }

        if (firstPattern.has(token.value)) {
            yield* parseBuildPattern(pattern.slice(1), rest, parse)
            return
        }

        if (pattern.length !== 1) {
            return
        }

        for (const prefix of firstPattern) {
            if (!prefix || !token.value.startsWith(prefix)) {
                continue
            }

            yield [
                new Map(),
                [
                    {
                        ...token,
                        value: token.value.slice(prefix.length),
                        position: {
                            ...token.position,
                            column: token.position.column + prefix.length,
                        },
                    },
                    ...rest,
                ],
            ]
        }
    }
}
