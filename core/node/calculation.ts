import {
    BooleanValue,
    BrokenBracketError,
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    EvaluateFn,
    Expression,
    FormulaStackUnderflowError,
    InvalidFormulaError,
    Node,
    NonAtomicOperandError,
    isEvaluable,
    NotBooleanTypeError,
    Operator,
    RunFrame,
    Token,
    ValueType,
    YaksokError,
    evaluate,
} from '@dalbit-yaksok/core'
import { blue } from '../util/terminal.ts'
// import { FunctionInvoke } from '@dalbit-yaksok/statement-function'

export class ValueWithParenthesis extends Node implements EvaluableObject {
    public subnode: EvaluableObject

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (evalFn) => evalFn(this.subnode),
        }
    }

    static override friendlyName = '괄호로 묶인 값'

    constructor(
        value: EvaluableObject,
        public closingParenthesis: Expression | null,
        public override tokens: Token[],
    ) {
        super()

        this.subnode = value
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        return await evaluate(this, runFrame)
    }

    override validate(): YaksokError[] {
        const errors = this.subnode.validate()

        const bracketErrors = this.closingParenthesis
            ? []
            : [
                  new BrokenBracketError({
                      resource: {
                          message: `괄호로 묶은 값에는 닫는 괄호가 필요해요. ${blue(')')}로 괄호를 닫아주세요.`,
                      },
                      node: this,
                      scope: this.scope,
                  }),
              ]

        return errors.concat(bracketErrors)
    }
}

export class NotExpression extends Node implements EvaluableObject {
    public subnode: EvaluableObject

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (evalFn) => {
                const value = await evalFn(this.subnode)

                if (!(value instanceof BooleanValue)) {
                    throw new NotBooleanTypeError({
                        resource: {
                            value,
                        },
                        tokens: this.tokens,
                    })
                }

                return new BooleanValue(!value.value)
            },
        }
    }

    static override friendlyName = '부정'

    constructor(
        value: EvaluableObject,
        public override tokens: Token[],
    ) {
        super()

        this.subnode = value
    }

    async execute(runFrame: RunFrame): Promise<BooleanValue> {
        return (await evaluate(this, runFrame)) as BooleanValue
    }

    override validate(): YaksokError[] {
        return this.subnode.validate()
    }
}

export class Formula extends Node implements EvaluableObject {
    public subnode: (EvaluableObject | Operator)[]

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (evalFn, runFrame) =>
                this.executeWithEvaluate(evalFn, runFrame),
        }
    }

    static override friendlyName = '계산식'

    public override parsingErrors: YaksokError[] = []

    override get isNonAtomicOperand(): boolean {
        return true
    }

    constructor(
        terms: (EvaluableObject | Operator)[],
        public override tokens: Token[],
    ) {
        super()

        this.subnode = terms
        for (const term of terms) {
            if (isEvaluable(term) && term.isNonAtomicOperand) {
                this.parsingErrors.push(new NonAtomicOperandError(term.tokens))
            }
        }
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        return evaluate(this, runFrame)
    }

    private async executeWithEvaluate(
        evalFn: EvaluateFn,
        runFrame: RunFrame,
    ): Promise<ValueType> {
        const rpn = this.toRPN()
        const stack: { thunk: () => Promise<ValueType>; tokens: Token[] }[] = []

        for (const item of rpn) {
            if (item instanceof Operator) {
                if (stack.length < item.arity) {
                    throw new FormulaStackUnderflowError({
                        resource: { formula: this },
                        tokens: this.tokens,
                    })
                }

                const operands = stack.splice(stack.length - item.arity)

                // 피연산자(들) 뒤에 연산자 토큰을 붙인다. 이항 연산자의
                // 오른쪽 피연산자가 있으면 그 토큰이 맨 뒤에 온다.
                const combinedTokens = [
                    ...operands[0].tokens,
                    ...item.tokens,
                    ...(operands[1]?.tokens ?? []),
                ]

                // 연산자 결과도 thunk로 올림 — 피연산자가 먼저 평가된 후 combined 토큰 리포트
                const operandThunks = operands.map((operand) => operand.thunk)
                stack.push({
                    thunk: async () => {
                        try {
                            const result = await item.call(
                                operandThunks[0],
                                operandThunks[1],
                            )
                            return result
                        } catch (e) {
                            if (e instanceof YaksokError && !e.scope) {
                                e.scope = runFrame.scope
                            }

                            throw e
                        }
                    },
                    tokens: combinedTokens,
                })
            } else {
                stack.push({
                    thunk: async () => {
                        return evalFn(item)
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

    private toRPN(): (EvaluableObject | Operator)[] {
        const outputQueue: (EvaluableObject | Operator)[] = []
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
        if (current.rightAssociative) {
            // Right associative: pop only if top has GREATER precedence
            return top.precedence > current.precedence
        }

        // Left associative: pop if top has GREATER OR EQUAL precedence
        return top.precedence >= current.precedence
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
