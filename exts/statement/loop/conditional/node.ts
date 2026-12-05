import {
    Block,
    EvaluableObject,
    LoopWithoutBodyError,
    RunFrame,
    Scope,
    Statement,
    StatementCapability,
    StatementObject,
    Token,
    YaksokError,
    isTruthy,
    onRunChild,
} from '@dalbit-yaksok/core'
import { ContinueSignal } from '../continue/signal'
import { BreakSignal } from '../break/signal'

export class ConditionalLoop implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    static friendlyName = '반복 동안'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        private condition: EvaluableObject,
        private body: Block,
        public tokens: Token[],
    ) {}

    async execute(runFrame: RunFrame) {
        if (this.body.tokens.length === 0) {
            return
        }

        try {
            while (true) {
                const conditionValue = await this.condition.execute(runFrame)
                if (!isTruthy(conditionValue)) {
                    break
                }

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
            if (!(e instanceof BreakSignal)) {
                throw e
            }
        }
    }

    validate(): YaksokError[] {
        const childErrors = this.body.validate()
        const conditionErrors = this.condition.validate()

        const hasBodyError =
            this.body.statements.length === 0
                ? new LoopWithoutBodyError({
                      tokens: this.tokens,
                  })
                : null

        return [...conditionErrors, ...childErrors, hasBodyError].filter(
            Boolean,
        ) as YaksokError[]
    }
}
