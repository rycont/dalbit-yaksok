import {
    EvaluableObject,
    EvaluateFn,
    EvaluateOptions,
    MutationHandle,
    MutationOp,
    RunFrame,
    Scope,
    SlotKey,
    Token,
    TrackingContext,
    ValueType,
    YaksokError,
    evaluate,
    runInBatch,
} from '@dalbit-yaksok/core'

export const Statement = Symbol('Statement')

export type StatementCleanup = () => void | Promise<void>

export interface StatementContext {
    evaluate: EvaluateFn
    run: (
        node: StatementObject,
        frame?: RunFrame,
    ) => Promise<StatementCleanup>
    mutate: (
        slotKey: SlotKey,
        op: MutationOp,
        targetFrame?: RunFrame,
    ) => Promise<void>
}

export interface StatementCapability {
    execute: (
        runFrame: RunFrame,
        context?: StatementContext,
    ) => Promise<StatementCleanup | void>
}

export interface StatementObject {
    readonly [Statement]: StatementCapability
    scope: Scope

    validate(): YaksokError[]
    execute(runFrame: RunFrame): Promise<void>

    tokens: Token[]
    parsingErrors: YaksokError[]
}

export function isStatement(value: unknown): value is StatementObject {
    return typeof value === 'object' && value !== null && Statement in value
}

export async function executeStatement(
    node: StatementObject,
    runFrame: RunFrame,
): Promise<void> {
    await node[Statement].execute(runFrame)
}

export async function executeReactiveStatement(
    node: StatementObject,
    runFrame: RunFrame,
): Promise<StatementCleanup> {
    let disposed = false
    let generation = 0
    let unsubscribers: (() => void)[] = []
    let lastCleanup: StatementCleanup | void
    const childCleanups = new Set<StatementCleanup>()
    const activeHandles = new Map<RunFrame, Map<SlotKey, MutationHandle>>()

    const clearSubscriptions = () => {
        for (const unsub of unsubscribers) {
            unsub()
        }
        unsubscribers = []
    }

    const runOnce = (): Promise<void> => runInBatch(async () => {
        if (disposed) {
            return
        }

        const currentGen = ++generation
        clearSubscriptions()

        if (lastCleanup) {
            const cleanup = lastCleanup
            lastCleanup = undefined
            await cleanup()
        }

        if (childCleanups.size > 0) {
            const pending = [...childCleanups]
            childCleanups.clear()
            for (const cleanup of pending) {
                await cleanup()
            }
        }

        if (disposed || currentGen !== generation) {
            return
        }

        const dependencies = new Map<RunFrame, Set<SlotKey>>()
        const tracker: TrackingContext = {
            track(frame, key) {
                const owner = frame.resolveOwnerFrame(key)
                let keys = dependencies.get(owner)
                if (!keys) {
                    keys = new Set()
                    dependencies.set(owner, keys)
                }
                keys.add(key)
            },
        }

        const boundEvaluate: EvaluateFn = (
            expr: EvaluableObject,
            optionsOrFrame?: EvaluateOptions | RunFrame,
        ): Promise<ValueType> => {
            if (
                typeof optionsOrFrame === 'object' &&
                optionsOrFrame !== null &&
                !('get' in optionsOrFrame && 'set' in optionsOrFrame)
            ) {
                return evaluate(expr, runFrame, optionsOrFrame, tracker)
            }
            return evaluate(
                expr,
                (optionsOrFrame as RunFrame | undefined) ?? runFrame,
                undefined,
                tracker,
            )
        }

        const context: StatementContext = {
            evaluate: boundEvaluate,
            run: async (child, frame = runFrame) => {
                const cleanup = await executeReactiveStatement(child, frame)
                if (disposed || currentGen !== generation) {
                    await cleanup()
                    return async () => {}
                }
                childCleanups.add(cleanup)
                return async () => {
                    childCleanups.delete(cleanup)
                    await cleanup()
                }
            },
            mutate: async (slotKey, op, targetFrame = runFrame) => {
                const owner = targetFrame.resolveOwnerFrame(slotKey)
                let frameHandles = activeHandles.get(owner)
                const existing = frameHandles?.get(slotKey)

                if (existing) {
                    await existing.update(op)
                    return
                }

                const handle = await owner.pushMutation(slotKey, op)
                if (disposed || currentGen !== generation) {
                    await handle.remove()
                    return
                }

                if (!frameHandles) {
                    frameHandles = new Map()
                    activeHandles.set(owner, frameHandles)
                }
                frameHandles.set(slotKey, handle)
            },
        }

        const cleanup = await node[Statement].execute(runFrame, context)

        if (disposed || currentGen !== generation) {
            if (cleanup) {
                await cleanup()
            }
            return
        }

        lastCleanup = cleanup

        for (const [owner, keys] of dependencies) {
            for (const key of keys) {
                const unsub = owner.subscribe(key, () => runOnce())
                unsubscribers.push(unsub)
            }
        }
    })

    await runOnce()

    return () => runInBatch(async () => {
        if (disposed) {
            return
        }
        disposed = true
        generation++
        clearSubscriptions()

        if (lastCleanup) {
            const cleanup = lastCleanup
            lastCleanup = undefined
            await cleanup()
        }

        if (childCleanups.size > 0) {
            const pending = [...childCleanups]
            childCleanups.clear()
            for (const cleanup of pending) {
                await cleanup()
            }
        }

        for (const frameHandles of activeHandles.values()) {
            for (const handle of frameHandles.values()) {
                await handle.remove()
            }
        }
        activeHandles.clear()
    })
}
