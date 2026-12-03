import {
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

export const operators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    sequential: true,
    *parse(node, tokens, parse) {
        const OperatorClass = operatorClasses[tokens[0].value]
        if (!OperatorClass) {
            return
        }

        const operator = new OperatorClass(undefined, [tokens[0]])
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
    },
}
