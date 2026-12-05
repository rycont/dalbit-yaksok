import {
    Block,
    EvaluableObject,
    IndexedValue,
    NotEnumerableValueForListLoopError,
    RunFrame,
    Scope,
    SlotKey,
    Statement,
    StatementCapability,
    StatementCleanup,
    StatementContext,
    StatementObject,
    StringValue,
    Token,
    ValueType,
    YaksokError,
    onRunChild,
} from '@dalbit-yaksok/core'
import { ContinueSignal } from '../continue/signal'
import { BreakSignal } from '../break/signal'

export class ListLoop implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame, context) => {
                if (context) {
                    return this.executeWithContext(runFrame, context)
                }
                return this.execute(runFrame)
            },
        }
    }
    public parsingErrors: YaksokError[] = []

    static friendlyName = '목록 반복'

    constructor(
        public scope: Scope,
        public list: EvaluableObject,
        public indicator: SlotKey,
        public body: Block,
        public tokens: Token[],
    ) {}

    private async executeWithContext(
        runFrame: RunFrame,
        context: StatementContext,
    ): Promise<StatementCleanup> {
        const list = await context.evaluate(this.list)

        this.assertRepeatTargetIsList(list)

        const cleanups: StatementCleanup[] = []

        try {
            for (const value of list.enumerate()) {
                await onRunChild({
                    scope: this.scope,
                    childTokens: this.body.tokens,
                    skipReport: true,
                })

                const childFrame = runFrame.createChild(this.body.scope)
                childFrame.set(this.indicator, value)

                try {
                    const cleanup = await context.run(this.body, childFrame)
                    cleanups.push(cleanup)
                } catch (e) {
                    if (e instanceof ContinueSignal) continue
                    throw e
                }
            }
        } catch (e) {
            if (!(e instanceof BreakSignal)) throw e
        }

        return async () => {
            for (let i = cleanups.length - 1; i >= 0; i--) {
                await cleanups[i]()
            }
        }
    }

    async execute(runFrame: RunFrame): Promise<void> {
        const list = await this.list.execute(runFrame)

        this.assertRepeatTargetIsList(list)

        try {
            for (const value of list.enumerate()) {
                await onRunChild({
                    scope: this.scope,
                    childTokens: this.body.tokens,
                    skipReport: true,
                })

                const childFrame = runFrame.createChild(this.body.scope)
                childFrame.set(this.indicator, value)

                try {
                    await this.body.execute(childFrame)
                } catch (e) {
                    if (e instanceof ContinueSignal) continue
                    throw e
                }
            }
        } catch (e) {
            if (!(e instanceof BreakSignal)) throw e
        }
    }

    assertRepeatTargetIsList(
        target: ValueType,
    ): asserts target is IndexedValue | StringValue {
        if (target instanceof IndexedValue || target instanceof StringValue) {
            return
        }

        throw new NotEnumerableValueForListLoopError({
            resource: {
                value: target,
            },
            tokens: this.list.tokens,
        })
    }

    validate(): YaksokError[] {
        const listErrors = this.list.validate()
        const bodyErrors = this.body.validate()

        return [...listErrors, ...bodyErrors]
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
