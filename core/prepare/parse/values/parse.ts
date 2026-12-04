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
import { booleanStarter } from './rules/boolean'
import { dictStarter } from './rules/dict'
import { emptyStarter } from './rules/empty'
import { indexComposer } from './rules/index'
import { listStarter } from './rules/list'
import { numberStarter } from './rules/number'
import {
    keywordOperators,
    operators,
    postfixNotComposer,
    prefixNotStarter,
} from './rules/operator'
import { callComposer, parenthesisStarter } from './rules/parenthesis'
import { stringStarters } from './rules/string'
import { typeOfComposer } from './rules/typeof'

type ValueParserCaller = StartingTokenParser | ComposingTokenParser

const starters: StartingTokenParser[] = [
    numberStarter,
    emptyStarter,
    booleanStarter,
    prefixNotStarter,
    ...stringStarters,
    listStarter,
    dictStarter,
    parenthesisStarter,
]
const composers: ComposingTokenParser[] = [
    operators,
    keywordOperators,
    postfixNotComposer,
    indexComposer,
    callComposer,
    typeOfComposer,
]

export function* parseValue(
    builders: readonly BuilderPattern[],
    tokens: Token[],
    stackedTries = new Map<SlotKey, Token>(),
    caller?: ValueParserCaller,
): ValueParseResult {
    const firstToken = tokens[0]
    if (!firstToken) {
        return
    }

    for (const builder of builders) {
        const slotCandidates = parseBuildPattern(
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
            const consumed = tokens.slice(0, tokens.length - leftTokens.length)
            const node = builder.build(argsMap, consumed)
            if (node === null) {
                continue
            }
            yield* parseComposer(node, leftTokens)
            yield [node, leftTokens]
        }
    }

    for (const starter of starters) {
        if (starter.tokenType !== firstToken.type) {
            continue
        }

        if (starter.value && !starter.value.has(firstToken.value)) {
            continue
        }

        const startingCandidates = starter.parse(tokens, (parsingTokens) =>
            parseValue(builders, parsingTokens, stackedTries, starter),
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
            // 같은 파싱 함수를 공유하는 연산자는 하나의 수식으로 이어 붙인다.
            if (composer.sequential && composer.parse === caller?.parse) {
                continue
            }

            if (composer.tokenType !== firstToken.type) {
                continue
            }

            if (composer.value && !composer.value.has(firstToken.value)) {
                continue
            }

            const candidates = composer.parse(parsed, tokens, (parsingTokens) =>
                parseValue(builders, parsingTokens, stackedTries, composer),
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
