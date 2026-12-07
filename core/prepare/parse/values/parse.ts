import {
    Evaluable,
    BuilderPattern,
    ExpectedPatternTokenError,
    IncompleteEvaluable,
    SlotKey,
    SlotPattern,
    Token,
    TOKEN_TYPE,
    YaksokError,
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
import {
    keywordOperators,
    operators,
    prefixNotStarter,
} from './rules/operator'
import { callComposer, parenthesisStarter } from './rules/parenthesis'
import { stringStarters } from './rules/string'
import { typeCastComposer } from './rules/typecast'
import { typeOfComposer } from './rules/typeof'

const starters: StartingTokenParser[] = [
    numberStarter,
    emptyStarter,
    prefixNotStarter,
    ...stringStarters,
    listStarter,
    dictStarter,
    parenthesisStarter,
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
): ValueParseResult {
    const failure: { furthest?: PatternMismatch; expected: Set<string> } = {
        expected: new Set(),
    }
    let complete = false
    for (const candidate of parseCandidates(
        builders,
        tokens,
        extraStarters,
        (mismatch) => {
            const previous = failure.furthest?.position
            const { line, column } = mismatch.position
            if (
                !previous ||
                line > previous.line ||
                (line === previous.line && column > previous.column)
            ) {
                failure.furthest = mismatch
                failure.expected.clear()
            }
            const furthest = failure.furthest?.position
            if (furthest?.line === line && furthest.column === column) {
                for (const word of mismatch.expected) {
                    failure.expected.add(word)
                }
            }
        },
    )) {
        complete ||= candidate[1].length === 0
        yield candidate
    }
    if (complete) {
        return
    }

    if (failure.furthest) {
        const { prefix, actual, position } = failure.furthest
        const node = new IncompleteEvaluable([], tokens)
        node.parsingErrors.push(
            new ExpectedPatternTokenError(
                prefix,
                [...failure.expected],
                actual,
                position,
            ),
        )
        yield [node, []]
        return
    }

    // Try one incomplete span at a time, preserving as much of the prefix as possible.
    for (let index = tokens.length - 1; index >= 0; index--) {
        const recovery = { token: tokens[index], errors: new Set<YaksokError>() }
        for (const [node, rest] of parseCandidates(
            builders,
            tokens,
            extraStarters,
            undefined,
            recovery,
        )) {
            if (node.validate().some((error) => recovery.errors.has(error))) {
                yield [node, rest]
                if (rest.length === 0) {
                    return
                }
            }
        }
    }
}

type PatternMismatch = {
    position: Token['position']
    prefix: Token[]
    expected: ReadonlySet<string>
    actual?: Token
}

function* parseCandidates(
    builders: readonly BuilderPattern[],
    tokens: Token[],
    extraStarters: readonly StartingTokenParser[],
    onMismatch?: (failure: PatternMismatch) => void,
    recovery?: { token: Token; errors: Set<YaksokError> },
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

                yield* parseCandidates(
                    builders,
                    parsingTokens,
                    extraStarters,
                    onMismatch,
                    recovery,
                    newTries,
                )
            },
            onMismatch,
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
            parseCandidates(
                builders,
                parsingTokens,
                extraStarters,
                onMismatch,
                recovery,
                stackedTries,
            ),
        )

        for (const candidate of startingCandidates) {
            yield* parseComposer(...candidate)
            yield candidate
        }
    }

    if (recovery?.token === firstToken) {
        for (let length = 1; length <= tokens.length; length++) {
            const node = new IncompleteEvaluable([], tokens.slice(0, length))
            const [error] = node.validate()
            node.parsingErrors.push(error)
            recovery.errors.add(error)
            const rest = tokens.slice(length)
            yield* parseComposer(node, rest)
            yield [node, rest]
        }
    }

    function* parseComposer(
        parsed: Evaluable,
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

            const candidates = composer.parse(
                parsed,
                tokens,
                (parsingTokens) =>
                    parseCandidates(
                        builders,
                        parsingTokens,
                        extraStarters,
                        onMismatch,
                        recovery,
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
    onMismatch?: (failure: PatternMismatch) => void,
    originalTokens = tokens,
): Generator<[Map<SlotKey, Evaluable>, Token[]]> {
    if (pattern.length === 0) {
        yield [new Map(), tokens]
        return
    }
    const firstPattern = pattern[0]

    if (typeof firstPattern === 'symbol') {
        if (tokens.length === 0) {
            return
        }
        for (const candidate of parse(firstPattern, tokens)) {
            const [parsed, leftTokens] = candidate

            for (const leftCandidate of parseBuildPattern(
                pattern.slice(1),
                leftTokens,
                parse,
                onMismatch,
                originalTokens,
            )) {
                const [argsMap, unparsedTokens] = leftCandidate

                const newArgsMap = new Map(argsMap)
                newArgsMap.set(firstPattern, parsed)

                yield [newArgsMap, unparsedTokens]
            }
        }
    } else {
        const [token, ...rest] = tokens
        if (
            token?.type === TOKEN_TYPE.IDENTIFIER &&
            firstPattern.has(token.value)
        ) {
            yield* parseBuildPattern(
                pattern.slice(1),
                rest,
                parse,
                onMismatch,
                originalTokens,
            )
            return
        }

        if (token?.type === TOKEN_TYPE.IDENTIFIER && pattern.length === 1) {
            let matched = false
            for (const prefix of firstPattern) {
                if (!prefix || !token.value.startsWith(prefix)) {
                    continue
                }
                matched = true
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
            if (matched) {
                return
            }
        }
        if (onMismatch && tokens.length < originalTokens.length) {
            const prefix = originalTokens.slice(
                0,
                originalTokens.length - tokens.length,
            )
            const last = prefix[prefix.length - 1]
            onMismatch({
                prefix,
                expected: firstPattern,
                actual: token,
                position: token?.position ?? {
                    ...last.position,
                    column: last.position.column + last.value.length,
                },
            })
        }
    }
}
