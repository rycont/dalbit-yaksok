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
    OrOperator,
    PlusOperator,
    PowerOperator,
    RangeOperator,
    TOKEN_TYPE,
} from '../../../../mod'
import type { Operator, Scope, Token } from '../../../../mod'

import type { ComposingTokenParser } from '../rule'

type OperatorClass = new (scope: Scope | undefined, tokens: Token[]) => Operator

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
}

const parseOperator: ComposingTokenParser['parse'] = function* (
    node,
    tokens,
    parse,
) {
    const [token] = tokens
    const classes =
        token.type === TOKEN_TYPE.IDENTIFIER
            ? keywordOperatorClasses
            : operatorClasses
    const OperatorClass = classes[token.value]
    if (!OperatorClass) {
        return
    }

    const operator = new OperatorClass(undefined, [token])
    const leftTerms = node instanceof Formula ? node.subnode : [node]

    for (const [right, leftTokens] of parse(tokens.slice(1))) {
        yield [
            new Formula(
                [...leftTerms, operator, right],
                node.tokens.concat(
                    tokens.slice(0, tokens.length - leftTokens.length),
                ),
            ),
            leftTokens,
        ]
    }
}

export const operators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    value: new Set(Object.keys(operatorClasses)),
    sequential: true,
    parse: parseOperator,
}

export const keywordOperators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(Object.keys(keywordOperatorClasses)),
    sequential: true,
    parse: parseOperator,
}
