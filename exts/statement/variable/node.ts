import {
    EvaluableObject,
    Identifier,
    ReferenceSlot,
    RunFrame,
    Scope,
    Statement,
    StatementCapability,
    StatementContext,
    StatementObject,
    Token,
    YaksokError,
    assignerToOperatorMap,
} from '@dalbit-yaksok/core'

export class SetVariable implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame, context) => {
                if (context) {
                    return this.executeWithContext(context)
                }
                return this.execute(runFrame)
            },
        }
    }
    static friendlyName = '변수 정하기'

    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        public target: Identifier,
        private evaluator: EvaluableObject,
        public tokens: Token[],
        public operator: string,
    ) {}

    private async executeWithContext(context: StatementContext): Promise<void> {
        const targetSlot = this.target[ReferenceSlot]

        if (!targetSlot) {
            throw this.target.validate()[0]
        }

        const operatorNode =
            assignerToOperatorMap[
                this.operator as keyof typeof assignerToOperatorMap
            ]

        const operand = await context.evaluate(this.evaluator)

        if (!operatorNode) {
            await context.mutate(targetSlot, () => operand)
            return
        }

        const tempOperator = new operatorNode(this.scope, this.tokens)

        await context.mutate(targetSlot, async (prevValue) => {
            try {
                return await tempOperator.call(
                    () => Promise.resolve(prevValue),
                    () => Promise.resolve(operand),
                )
            } catch (error) {
                if (error instanceof YaksokError) {
                    if (!error.tokens) {
                        error.tokens = this.tokens
                    }
                }

                throw error
            }
        })
    }

    async execute(runFrame: RunFrame) {
        const targetSlot = this.target[ReferenceSlot]

        if (!targetSlot) {
            throw this.target.validate()[0]
        }

        const operatorNode =
            assignerToOperatorMap[
                this.operator as keyof typeof assignerToOperatorMap
            ]

        const operand = await this.evaluator.execute(runFrame)

        let newValue = operand

        if (operatorNode) {
            const oldValue = this.target.execute(runFrame)
            const tempOperator = new operatorNode(this.scope, this.tokens)

            try {
                newValue = await tempOperator.call(
                    () => Promise.resolve(oldValue),
                    () => Promise.resolve(operand),
                )
            } catch (error) {
                if (error instanceof YaksokError) {
                    if (!error.tokens) {
                        error.tokens = this.tokens
                    }
                }

                throw error
            }
        }

        runFrame.set(targetSlot, newValue)
    }

    validate(): YaksokError[] {
        if (this.parsingErrors.length) {
            for (const error of this.parsingErrors) {
                if (!error.scope) {
                    error.scope = this.scope
                }

                if (!error.tokens) {
                    error.tokens = this.tokens
                }
            }
        }

        const errors = this.evaluator.validate()
        return this.parsingErrors.concat(errors)
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
