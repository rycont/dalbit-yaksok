import {
    Block,
    EvaluableObject,
    LoopCountIsNotNumberError,
    NumberValue,
    RunFrame,
    Scope,
    Statement,
    StatementCapability,
    StatementObject,
    Token,
    YaksokError,
    onRunChild,
} from '@dalbit-yaksok/core'
import { ContinueSignal } from '../continue/signal'
import { BreakSignal } from '../break/signal'

export class CountLoop implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    static friendlyName = '횟수 반복'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        private count: EvaluableObject,
        private body: Block,
        public tokens: Token[],
    ) {}

    async execute(runFrame: RunFrame): Promise<void> {
        const countValue = await this.count.execute(runFrame)

        if (!(countValue instanceof NumberValue)) {
            throw new LoopCountIsNotNumberError({
                tokens: this.count.tokens,
                value: countValue,
            })
        }

        const countNumber = countValue.value

        try {
            for (let i = 0; i < countNumber; i++) {
                await onRunChild({
                    scope: this.scope,
                    childTokens: this.body.tokens,
                    skipReport: true,
                })
                try {
                    await this.body.execute(runFrame)
                } catch (e) {
                    if (e instanceof ContinueSignal) continue
                    throw e
                }
            }
        } catch (e) {
            if (!(e instanceof BreakSignal)) throw e
        }
    }

    validate(): YaksokError[] {
        return this.body.validate()
    }
}
