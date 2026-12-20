import {
    TokenLine,
    IncompleteEvaluable,
    StatementObject,
    parseValue,
    Block,
    FactoryResult,
    RDRule,
    createLineFetcher,
    Scope,
    FactoryParsers,
    Evaluator,
    IndentLevelMismatchError,
    MissingStatementBody,
    EmptyEvaluable,
    AmbiguousExpressionError,
    EvaluableObject,
    NonAtomicOperandError,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createMentionStarter } from '../values/rules/mention'
import { mentionBlockRule } from './mention'

export function parseStatement(
    lines: TokenLine[],
    scope: Scope,
): StatementObject[] {
    const parsed =
        scope
            .getRuleListStack()
            .flatMap((ruleList) => ruleList.statement)
            .map((rdRule) => createStatement(rdRule, lines, scope))
            .find((p) => p !== null) ||
        (lines[0]?.validTokens[0]?.type === TOKEN_TYPE.MENTION
            ? createStatement(mentionBlockRule, lines, scope)
            : null) ||
        createStatement(Evaluator.expressionFallback, lines, scope)!

    const newScope = parsed.scope || scope

    const leftLines = lines.slice(parsed.consumed.currentIndex)

    if (leftLines.length === 0) {
        return [parsed.instance]
    }

    const baseLevel = lines[0].level

    if (lines[0].level !== leftLines[0].level) {
        const baseLevelIndex = leftLines.findIndex((l) => l.level === baseLevel)

        const lastBrokenIndentIndex =
            baseLevelIndex === -1 ? leftLines.length - 1 : baseLevelIndex - 1

        const brokenBlock = new Block(scope, [], lines[0].validTokens)

        brokenBlock.parsingErrors = parsed.instance.parsingErrors.concat(
            new IndentLevelMismatchError({
                resource: {
                    expected: lines[0].level,
                },
                scope: scope,
                tokens: leftLines[0].validTokens,
            }),
        )

        if (lastBrokenIndentIndex === leftLines.length - 1) {
            return [parsed.instance, brokenBlock]
        }

        return [parsed.instance, brokenBlock].concat(
            parseStatement(leftLines.slice(lastBrokenIndentIndex + 1), scope),
        )
    }

    const followingStatement = parseStatement(leftLines, newScope)

    return [parsed.instance].concat(followingStatement)
}

function createStatement(
    rdrule: RDRule,
    lines: TokenLine[],
    scope: Scope,
): FactoryResult | null {
    const parser: FactoryParsers = {
        statement(blockTokenLines, subScope = scope) {
            if (blockTokenLines.length === 0) {
                const node = new Block(subScope, [], [])

                node.parsingErrors = [new MissingStatementBody(rdrule.name)]

                return node
            }

            const statements = parseStatement(blockTokenLines, subScope)
            const blockTokens = blockTokenLines.flatMap((l) => l.validTokens)
            const node = new Block(subScope, statements, blockTokens)

            return node
        },
        value(valueTokens) {
            if (valueTokens.length === 0) {
                return new EmptyEvaluable(scope)
            }

            const builders = scope
                .enumerateParent()
                .flatMap((current) => current.builderPatterns)
                .toArray()

            let first: EvaluableObject | undefined
            let preferred: EvaluableObject | undefined
            let fallback: EvaluableObject | undefined
            let multiplePreferred = false
            let multipleFallback = false

            for (const [node, leftTokens] of parseValue(builders, valueTokens, [
                createMentionStarter(scope),
            ])) {
                if (leftTokens.length !== 0) {
                    continue
                }

                first ??= node
                const errors = node.validate()
                if (errors.length === 0) {
                    multiplePreferred ||= preferred !== undefined
                    preferred ??= node
                } else if (
                    errors.every(
                        (error) => error instanceof NonAtomicOperandError,
                    )
                ) {
                    multipleFallback ||= fallback !== undefined
                    fallback ??= node
                }
            }

            // Only reconsider selection when a candidate requests an alternative.
            if (
                fallback &&
                (preferred ? multiplePreferred : multipleFallback)
            ) {
                const invalid = new IncompleteEvaluable([], valueTokens)
                invalid.parsingErrors.push(
                    new AmbiguousExpressionError(scope, valueTokens),
                )
                return invalid
            }

            return (
                preferred ??
                fallback ??
                first ??
                new IncompleteEvaluable([], valueTokens)
            )
        },
    }

    const result = rdrule.factory(createLineFetcher<true>(lines), parser, scope)

    return result
}
