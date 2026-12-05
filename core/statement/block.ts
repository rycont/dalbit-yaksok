import {
    YaksokError,
    Scope,
    AbortedSessionSignal,
    Statement,
    StatementCleanup,
    StatementContext,
    executeStatement,
    executeReactiveStatement,
    type StatementCapability,
    type StatementObject,
    type Token,
    RunFrame,
} from '@dalbit-yaksok/core'

export class Block implements StatementObject {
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
    static friendlyName = '코드 덩어리'

    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        public statements: StatementObject[],
        public tokens: Token[],
    ) {}

    async execute(runFrame: RunFrame): Promise<void> {
        for (const child of this.statements) {
            await onRunChild({
                childTokens: child.tokens,
                scope: this.scope,
            })

            await executeStatement(child, runFrame)
        }
    }

    async executeReactive(runFrame: RunFrame): Promise<StatementCleanup> {
        return executeReactiveStatement(this, runFrame)
    }

    private async executeWithContext(
        runFrame: RunFrame,
        context: StatementContext,
    ): Promise<StatementCleanup> {
        const cleanups: StatementCleanup[] = []

        for (const child of this.statements) {
            await onRunChild({
                childTokens: child.tokens,
                scope: this.scope,
            })

            const cleanup = await context.run(child, runFrame)
            cleanups.push(cleanup)
        }

        return async () => {
            for (let i = cleanups.length - 1; i >= 0; i--) {
                await cleanups[i]()
            }
        }
    }

    validate(): YaksokError[] {
        const childErrors = this.statements.flatMap((child) => child.validate())

        for (const error of this.parsingErrors) {
            error.scope ??= this.scope
            error.tokens ??= this.tokens
        }

        return childErrors.concat(this.parsingErrors)
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}

export async function onRunChild({
    scope,
    childTokens,
}: {
    scope: Scope
    childTokens: Token[]
    skipReport?: boolean
}) {
    if (!scope.session) {
        return
    }

    if (scope.session.runtimeContext?.abort?.signal.aborted) {
        throw new AbortedSessionSignal(childTokens)
    }

    await scope.session.tick()

    const throttle = scope.session.runtimeContext?.throttle ?? 0

    if (
        0 < throttle &&
        scope.codeFile &&
        scope.session.runtimeContext?.entry.has(scope.codeFile)
    ) {
        await new Promise((ok) => setTimeout(ok, throttle))
    }
}
