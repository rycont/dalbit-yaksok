import {
    AmbiguousFormulaBoundary,
    AndOperator,
    BooleanValue,
    DivideOperator,
    EqualOperator,
    Evaluable,
    FormulaStackUnderflowError,
    GreaterThanOperator,
    GreaterThanOrEqualOperator,
    IntegerDivideOperator,
    InvalidFormulaError,
    LessThanOperator,
    LessThanOrEqualOperator,
    MinusOperator,
    ModularOperator,
    MultiplyOperator,
    NotBooleanTypeError,
    NotEqualOperator,
    Operator,
    OrOperator,
    PlusOperator,
    PowerOperator,
    RangeOperator,
    RunFrame,
    Scope,
    Token,
    ValueType,
    YaksokError,
} from '@dalbit-yaksok/core'
// import { FunctionInvoke } from '@dalbit-yaksok/statement-function'

export class ValueWithParenthesis extends Evaluable<Evaluable> {
    static override friendlyName = '괄호로 묶인 값'

    constructor(
        value: Evaluable,
        public override tokens: Token[],
    ) {
        super()

        this.subnode = value
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        return await this.subnode.execute(runFrame)
    }

    override validate(): YaksokError[] {
        return this.subnode.validate()
    }
}

export class NotExpression extends Evaluable<Evaluable> {
    static override friendlyName = '부정'

    constructor(
        value: Evaluable,
        public override tokens: Token[],
    ) {
        super()

        this.subnode = value
    }

    override async execute(runFrame: RunFrame): Promise<BooleanValue> {
        const value = await this.subnode.execute(runFrame)

        if (!(value instanceof BooleanValue)) {
            throw new NotBooleanTypeError({
                resource: {
                    value,
                },
                tokens: this.tokens,
            })
        }

        return new BooleanValue(!value.value)
    }

    override validate(): YaksokError[] {
        return this.subnode.validate()
    }
}

export class Formula extends Evaluable<(Evaluable | Operator)[]> {
    static override friendlyName = '계산식'

    public parsingErrors: YaksokError[] = []

    constructor(
        scope: Scope,
        terms: (Evaluable | Operator)[],
        public override tokens: Token[],
    ) {
        super()

        if (terms[terms.length - 1] instanceof FunctionInvoke) {
            this.parsingErrors = this.parsingErrors.concat([
                new AmbiguousFormulaBoundary({
                    tokens: terms[terms.length - 2].tokens.concat(
                        terms[terms.length - 1].tokens,
                    ),
                    node: this,
                    scope: scope,
                }),
            ])
        }

        this.subnode = terms
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        const rpn = this.toRPN()
        const stack: { thunk: () => Promise<ValueType>; tokens: Token[] }[] = []

        for (const item of rpn) {
            if (item instanceof Operator) {
                const right = stack.pop()
                const left = stack.pop()

                if (!left || !right) {
                    throw new FormulaStackUnderflowError({
                        resource: { formula: this },
                        tokens: this.tokens,
                    })
                }

                const combinedTokens = [
                    ...left.tokens,
                    ...item.tokens,
                    ...right.tokens,
                ]

                // 연산자 결과도 thunk로 올림 — 피연산자가 먼저 평가된 후 combined 토큰 리포트
                const leftThunk = left.thunk
                const rightThunk = right.thunk
                stack.push({
                    thunk: async () => {
                        try {
                            const result = await item.call(
                                leftThunk,
                                rightThunk,
                            )
                            return result
                        } catch (e) {
                            if (e instanceof YaksokError && !e.scope) {
                                e.scope = this.scope
                            }

                            throw e
                        }
                    },
                    tokens: combinedTokens,
                })
            } else {
                stack.push({
                    thunk: async () => {
                        return item.execute(runFrame)
                    },
                    tokens: item.tokens,
                })
            }
        }

        if (stack.length !== 1) {
            throw new InvalidFormulaError({
                resource: { formula: this },
                tokens: this.tokens,
            })
        }

        return stack[0].thunk()
    }

    override validate(): YaksokError[] {
        for (const parsingError of this.parsingErrors) {
            parsingError.scope ||= this.scope
            parsingError.node ||= this
            parsingError.tokens ||= this.tokens
        }

        return this.subnode
            .flatMap((term) => term.validate())
            .concat(this.parsingErrors)
    }

    private toRPN(): (Evaluable | Operator)[] {
        const outputQueue: (Evaluable | Operator)[] = []
        const operatorStack: Operator[] = []

        for (const term of this.subnode) {
            if (term instanceof Operator) {
                while (
                    operatorStack.length > 0 &&
                    this.shouldPopOperator(
                        term,
                        operatorStack[operatorStack.length - 1],
                    )
                ) {
                    outputQueue.push(operatorStack.pop()!)
                }
                operatorStack.push(term)
            } else {
                outputQueue.push(term)
            }
        }

        while (operatorStack.length > 0) {
            outputQueue.push(operatorStack.pop()!)
        }

        return outputQueue
    }

    private shouldPopOperator(current: Operator, top: Operator): boolean {
        const currentPrecedence = this.getPrecedence(current)
        const topPrecedence = this.getPrecedence(top)

        if (current instanceof PowerOperator) {
            // Right associative: pop only if top has GREATER precedence
            return topPrecedence > currentPrecedence
        }

        // Left associative: pop if top has GREATER OR EQUAL precedence
        return topPrecedence >= currentPrecedence
    }

    private getPrecedence(operator: Operator): number {
        if (operator instanceof PowerOperator) return 5
        if (
            operator instanceof MultiplyOperator ||
            operator instanceof DivideOperator ||
            operator instanceof IntegerDivideOperator ||
            operator instanceof ModularOperator
        ) {
            return 4
        }
        if (
            operator instanceof PlusOperator ||
            operator instanceof MinusOperator
        ) {
            return 3
        }
        if (
            operator instanceof GreaterThanOperator ||
            operator instanceof LessThanOperator ||
            operator instanceof GreaterThanOrEqualOperator ||
            operator instanceof LessThanOrEqualOperator ||
            operator instanceof EqualOperator ||
            operator instanceof NotEqualOperator ||
            operator instanceof RangeOperator
        ) {
            return 2
        }
        if (operator instanceof AndOperator) return 1
        if (operator instanceof OrOperator) return 0

        return -1
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
