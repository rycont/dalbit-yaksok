import {
    AndOperator,
    DivideOperator,
    EqualOperator,
    Formula,
    GreaterThanOperator,
    GreaterThanOrEqualOperator,
    IntegerDivideOperator,
    LessThanOperator,
    LessThanOrEqualOperator,
    MinusOperator,
    ModularOperator,
    MultiplyOperator,
    NotEqualOperator,
    NotExpression,
    NotOperator,
    OrOperator,
    PlusOperator,
    PowerOperator,
    RangeOperator,
    TOKEN_TYPE,
} from '../../../../mod'
import type { Evaluable, Operator, Scope, Token } from '../../../../mod'

import type {
    ComposingTokenParser,
    NestedValueParser,
    StartingTokenParser,
} from '../rule'

type OperatorClass = new (
    scope: Scope | undefined,
    tokens: readonly Token[],
) => Operator

const operatorClasses: Record<string, OperatorClass> = {
    '+': PlusOperator,
    '-': MinusOperator,
    '*': MultiplyOperator,
    '/': DivideOperator,
    '**': PowerOperator,
    '//': IntegerDivideOperator,
    '%': ModularOperator,
    '>': GreaterThanOperator,
    '<': LessThanOperator,
    '>=': GreaterThanOrEqualOperator,
    '<=': LessThanOrEqualOperator,
    '==': EqualOperator,
    '!=': NotEqualOperator,
    '~': RangeOperator,
}

const keywordOperatorClasses: Record<string, OperatorClass> = {
    이고: AndOperator,
    고: AndOperator,
    이거나: OrOperator,
    거나: OrOperator,
    [NotOperator.sign]: NotOperator,
}

const parseOperator: ComposingTokenParser['parse'] = function* (
    node,
    tokens,
    parse,
) {
    for (const [terms, rest] of parseFormulaTerms([node], tokens, parse)) {
        yield [
            new Formula(
                terms,
                node.tokens.concat(
                    tokens.slice(0, tokens.length - rest.length),
                ),
            ),
            rest,
        ]
    }
}

function* parseFormulaTerms(
    terms: (Evaluable | Operator)[],
    tokens: readonly Token[],
    parse: NestedValueParser,
): Generator<[(Evaluable | Operator)[], readonly Token[]]> {
    const [token] = tokens
    const classes =
        token?.type === TOKEN_TYPE.OPERATOR
            ? operatorClasses
            : token?.type === TOKEN_TYPE.IDENTIFIER
              ? keywordOperatorClasses
              : undefined
    if (!classes || !Object.hasOwn(classes, token.value)) {
        return
    }

    const operator = new classes[token.value](undefined, [token])
    const rightTokens = tokens.slice(1)
    if (operator.arity === 1) {
        const next = [...terms, operator]
        yield* parseFormulaTerms(next, rightTokens, parse)
        yield [next, rightTokens]
        return
    }

    for (const [right, rest] of parse(rightTokens)) {
        const next = [...terms, operator, right]
        yield* parseFormulaTerms(next, rest, parse)
        yield [next, rest]
    }
}

export const operators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    value: new Set(Object.keys(operatorClasses)),
    sequence: Formula,
    parse: parseOperator,
}

export const keywordOperators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(Object.keys(keywordOperatorClasses)),
    sequence: Formula,
    parse: parseOperator,
}

export const prefixNotStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    value: new Set(['!']),
    *parse(tokens, parse) {
        for (const [operand, rest] of parse(tokens.slice(1))) {
            if (operand.isNonAtomicOperand) {
                continue
            }
            yield [
                new NotExpression(
                    operand,
                    tokens.slice(0, tokens.length - rest.length),
                ),
                rest,
            ]
        }
    },
}
