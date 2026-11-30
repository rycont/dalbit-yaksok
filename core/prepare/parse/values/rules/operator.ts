import {
    AndOperator,
    DivideOperator,
    EqualOperator,
    Evaluable,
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
    Operator,
    OrOperator,
    PlusOperator,
    PowerOperator,
    RangeOperator,
    Scope,
    Token,
    TOKEN_TYPE,
    TypeCast,
    TypeCastTarget,
    TypeOf,
} from '@dalbit-yaksok/core'
import { ComposingTokenParser, StartingTokenParser } from '../rule'

type OperatorClass = new (scope: Scope, tokens: Token[]) => Operator

const OPERATOR_CLASSES: Record<string, OperatorClass> = {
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

// 수식은 항과 연산자의 납작한 나열이다. 괄호로 묶이지 않은 피연산자 수식은
// 바깥 수식의 항으로 이어 붙이고, 묶음은 ValueWithParenthesis만 담당한다.
// 연산자 우선순위와 결합 방향은 Formula가 항 나열을 다시 조립할 때 정해진다.
function extendFormula(
    scope: Scope,
    left: Evaluable,
    operator: Operator,
    right: Evaluable,
): Formula {
    const leftTerms = left instanceof Formula ? left.subnode : [left]
    const rightTerms = right instanceof Formula ? right.subnode : [right]

    return new Formula(
        scope,
        [...leftTerms, operator, ...rightTerms],
        left.tokens.concat(operator.tokens, right.tokens),
    )
}

function createOperatorCompound(
    tokenType: TOKEN_TYPE,
    sign: string | string[],
    OperatorNode: OperatorClass,
): ComposingTokenParser {
    return {
        tokenType,
        value: Array.isArray(sign) ? new Set(sign) : new Set([sign]),
        *parse(node, tokens, scope, parse) {
            const operator = new OperatorNode(scope, [tokens[0]])

            for (const [operand, rest] of parse(tokens.slice(1))) {
                yield [extendFormula(scope, node, operator, operand), rest]
            }
        },
    }
}

const TYPECAST_KEYWORDS: { keywords: string[]; target: TypeCastTarget }[] = [
    { keywords: ['숫자로'], target: '숫자' },
    { keywords: ['문자열로', '문자로'], target: '문자열' },
    { keywords: ['참거짓으로', '불리언으로'], target: '참거짓' },
]

const typecastCompound: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['을', '를']),
    *parse(node, tokens, _scope) {
        for (const { keywords, target } of TYPECAST_KEYWORDS) {
            for (const keyword of keywords) {
                if (
                    tokens[1]?.type === TOKEN_TYPE.IDENTIFIER &&
                    tokens[1].value === keyword &&
                    tokens[2]?.type === TOKEN_TYPE.IDENTIFIER &&
                    tokens[2].value === '바꾸기'
                ) {
                    yield [
                        new TypeCast(
                            node,
                            target,
                            node.tokens.concat(tokens.slice(0, 3)),
                        ),
                        tokens.slice(3),
                    ]
                }

                if (
                    tokens[1]?.type === TOKEN_TYPE.IDENTIFIER &&
                    tokens[2]?.type === TOKEN_TYPE.IDENTIFIER &&
                    tokens[1].value + tokens[2].value === keyword &&
                    tokens[3]?.type === TOKEN_TYPE.IDENTIFIER &&
                    tokens[3].value === '바꾸기'
                ) {
                    yield [
                        new TypeCast(
                            node,
                            target,
                            node.tokens.concat(tokens.slice(0, 4)),
                        ),
                        tokens.slice(4),
                    ]
                }
            }
        }
    },
}

const typeOfCompound: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['의']),
    *parse(node, tokens) {
        if (
            tokens[1]?.type === TOKEN_TYPE.IDENTIFIER &&
            tokens[1].value === '값' &&
            tokens[2]?.type === TOKEN_TYPE.IDENTIFIER &&
            tokens[2].value === '종류'
        ) {
            yield [
                new TypeOf(node, node.tokens.concat(tokens.slice(0, 3))),
                tokens.slice(3),
            ]
        }
    },
}

// `아니다`는 오른쪽 피연산자가 없는 후위 단항 연산자다. 앞의 값이
// 수식이면 그 항 나열 뒤에 붙이고, 결합은 Formula가 우선순위로 정한다.
const notCompound: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['아니다']),
    *parse(node, tokens, scope) {
        const operator = new NotOperator(scope, [tokens[0]])
        const terms = node instanceof Formula ? node.subnode : [node]

        yield [
            new Formula(
                scope,
                [...terms, operator],
                node.tokens.concat(tokens[0]),
            ),
            tokens.slice(1),
        ]
    },
}

// `!` tokenizes as UNKNOWN. The operand is parsed with the full value
// parser, so every operand candidate becomes a Not candidate, longest first.
export const notStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.UNKNOWN,
    value: new Set(['!']),
    *parse(tokens, _scope, parse) {
        for (const [operand, rest] of parse(tokens.slice(1))) {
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

export const operatorCompounds: ComposingTokenParser[] = [
    ...Object.entries(OPERATOR_CLASSES).map(([sign, OperatorNode]) =>
        createOperatorCompound(TOKEN_TYPE.OPERATOR, sign, OperatorNode),
    ),
    createOperatorCompound(TOKEN_TYPE.IDENTIFIER, ['이고', '고'], AndOperator),
    createOperatorCompound(
        TOKEN_TYPE.IDENTIFIER,
        ['이거나', '거나'],
        OrOperator,
    ),
    notCompound,
    typeOfCompound,
    typecastCompound,
]
