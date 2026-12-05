import {
    EvaluableObject,
    RunFrame,
    Scope,
    Statement,
    StatementCapability,
    StatementContext,
    StatementObject,
    Token,
    YaksokError,
} from '@dalbit-yaksok/core'

export class Print implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame, context) => {
                if (context) {
                    const printFunction =
                        this.scope.session?.stdout ?? console.log
                    const evaluated = await context.evaluate(this.value)
                    printFunction(evaluated.toPrint())
                    return
                }
                return this.execute(runFrame)
            },
        }
    }
    static friendlyName = '보여주기'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        private value: EvaluableObject,
        public tokens: Token[],
    ) {}

    async execute(runFrame: RunFrame): Promise<void> {
        const printFunction = this.scope.session?.stdout ?? console.log
        const evaluated = await this.value.execute(runFrame)

        printFunction(evaluated.toPrint())
    }

    validate(): YaksokError[] {
        return this.value.validate()
    }
}
