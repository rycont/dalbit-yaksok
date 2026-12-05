import {
    ValueType,
    YaksokSession,
    CodeFile,
    RuleList,
    concatRuleList,
    Slot,
    Brand,
    EmptyValue,
    PrimitiveValue,
    SlotPattern,
    EvaluableObject,
    Token,
} from '@dalbit-yaksok/core'

export type SlotKey = Brand<symbol, 'SlotKey'>
export interface BuilderPattern {
    pattern: SlotPattern
    build(
        args: Map<SlotKey, EvaluableObject>,
        tokens: Token[],
    ): EvaluableObject | null
}

export class Scope {
    parent: Scope | null

    public slots = new Map<SlotKey, Slot>()
    public builderPatterns: readonly BuilderPattern[] = []

    public readonly id: string = crypto.randomUUID()

    public readonly session: YaksokSession
    public readonly codeFile?: CodeFile

    public ruleList: RuleList

    constructor(
        config:
            | {
                  codeFile?: CodeFile
                  session: YaksokSession
              }
            | {
                  parent: Scope
              },
    ) {
        if ('session' in config) {
            this.parent =
                config.session.baseFrame?.scope ??
                config.session.globalScope ??
                null
            this.codeFile = config.codeFile
            this.session = config.session

            const extendedRules: RuleList = {
                statement: config.session.extensions.flatMap(
                    (e) => e.capabilties.Grammer || [],
                ),
            }

            this.ruleList = extendedRules
        } else {
            this.parent = config.parent
            this.session = config.parent.session
            this.codeFile = config.parent.codeFile

            this.ruleList = {
                statement: [],
            }
        }
    }

    public addSlot(slot: Slot): SlotKey {
        const key = Symbol(slot.name || undefined) as SlotKey
        this.slots.set(key, slot)

        return key
    }

    public *getSlotNames(): Generator<string | symbol> {
        yield* this.slots.keys()

        if (this.parent) {
            yield* this.parent.getSlotNames()
        }
    }

    findSlot(name: string): [SlotKey | null, Scope] {
        const slot = this.slots
            .entries()
            .find((entry) => entry[1].name === name)?.[0]

        if (slot) {
            return [slot, this]
        }

        if (this.parent) {
            return this.parent.findSlot(name)
        }

        return [null, this]
    }

    public *getRuleListStack(): Generator<RuleList> {
        if (this.ruleList) {
            yield this.ruleList
        }

        if (this.parent) {
            yield* this.parent.getRuleListStack()
        } else {
            return
        }
    }

    public addRuleList(ruleList: RuleList) {
        this.ruleList = concatRuleList([this.ruleList, ruleList])
    }

    public addBuilderPattern(builderPattern: BuilderPattern) {
        this.builderPatterns = this.builderPatterns.concat(builderPattern)
    }

    public *enumerateParent(): Generator<Scope> {
        yield this

        if (this.parent) {
            yield* this.parent.enumerateParent()
        }

        return
    }
}

export type MutationOp = (prev: ValueType) => ValueType | Promise<ValueType>
export type SlotListener = () => void | Promise<void>

export interface MutationHandle {
    readonly id: symbol
    update(op: MutationOp): Promise<void>
    remove(): Promise<void>
}

interface MutationEntry {
    id: symbol
    op: MutationOp
}

function isSameValue(a: ValueType, b: ValueType): boolean {
    if (a === b) {
        return true
    }

    if (
        a instanceof PrimitiveValue &&
        b instanceof PrimitiveValue &&
        a.constructor === b.constructor
    ) {
        return a.value === b.value
    }

    return false
}

let batchDepth = 0
const pendingSlots = new Set<ReactiveSlot>()

export async function runInBatch<T>(fn: () => Promise<T> | T): Promise<T> {
    batchDepth++
    try {
        return await fn()
    } finally {
        batchDepth--
        if (batchDepth === 0) {
            while (pendingSlots.size > 0) {
                const toFlush = [...pendingSlots]
                pendingSlots.clear()
                for (const slot of toFlush) {
                    await slot.flushNotify()
                }
            }
        }
    }
}

class ReactiveSlot {
    public baseValue: ValueType = new EmptyValue()
    public cachedValue: ValueType = this.baseValue
    public lastNotifiedValue: ValueType = this.baseValue
    public mutations: MutationEntry[] = []
    public subscribers = new Set<SlotListener>()

    async flushNotify(): Promise<void> {
        if (isSameValue(this.lastNotifiedValue, this.cachedValue)) {
            return
        }
        this.lastNotifiedValue = this.cachedValue
        for (const listener of [...this.subscribers]) {
            await listener()
        }
    }

    private async scheduleNotify(): Promise<void> {
        if (this.subscribers.size === 0) {
            this.lastNotifiedValue = this.cachedValue
            return
        }
        if (batchDepth > 0) {
            pendingSlots.add(this)
            return
        }
        await this.flushNotify()
    }

    async recompute(): Promise<void> {
        let current = this.baseValue

        for (const entry of this.mutations) {
            current = await entry.op(current)
        }

        this.cachedValue = current
        await this.scheduleNotify()
    }

    setDirect(value: ValueType): void {
        this.mutations = []
        this.baseValue = value
        this.cachedValue = value

        if (batchDepth > 0) {
            pendingSlots.add(this)
            return
        }

        if (!isSameValue(this.lastNotifiedValue, value)) {
            this.lastNotifiedValue = value
            for (const listener of [...this.subscribers]) {
                void listener()
            }
        }
    }

    async pushMutation(op: MutationOp): Promise<MutationHandle> {
        const id = Symbol('mutation')
        const entry: MutationEntry = { id, op }
        this.mutations.push(entry)
        await this.recompute()

        return {
            id,
            update: async (nextOp: MutationOp) => {
                const target = this.mutations.find((m) => m.id === id)
                if (!target) {
                    return
                }
                target.op = nextOp
                await this.recompute()
            },
            remove: async () => {
                const idx = this.mutations.findIndex((m) => m.id === id)
                if (idx === -1) {
                    return
                }
                this.mutations.splice(idx, 1)
                await this.recompute()
            },
        }
    }
}

export interface RunFrame {
    get(key: SlotKey): ValueType
    set(key: SlotKey, value: ValueType): void
    pushMutation(key: SlotKey, op: MutationOp): Promise<MutationHandle>
    subscribe(key: SlotKey, listener: SlotListener): () => void
    resolveOwnerFrame(key: SlotKey): RunFrame
    createChild(scope: Scope): RunFrame
    readonly scope: Scope
}

export function createRunFrame(
    scope: Scope,
    parent: RunFrame | null,
): RunFrame {
    const slots = new Map<SlotKey, ReactiveSlot>(
        scope.slots.keys().map((key) => [key, new ReactiveSlot()]),
    )

    const instance: RunFrame = {
        scope,
        resolveOwnerFrame(key) {
            if (scope.slots.has(key)) {
                return instance
            }

            if (parent) {
                return parent.resolveOwnerFrame(key)
            }

            throw new Error(`Slot not found for key: ${String(key)}`)
        },
        get(key) {
            if (scope.slots.has(key)) {
                return slots.get(key)!.cachedValue
            }

            if (parent) {
                return parent.get(key)
            }

            throw '그럴리가 없음'
        },
        set(key, value) {
            if (scope.slots.has(key)) {
                slots.get(key)!.setDirect(value)
                return
            }

            if (parent) {
                parent.set(key, value)
                return
            }

            throw new Error('얘도 말이 안됨')
        },
        pushMutation(key, op) {
            if (scope.slots.has(key)) {
                return slots.get(key)!.pushMutation(op)
            }

            if (parent) {
                return parent.pushMutation(key, op)
            }

            throw new Error('Slot not found for pushMutation')
        },
        subscribe(key, listener) {
            if (scope.slots.has(key)) {
                const slot = slots.get(key)!
                slot.subscribers.add(listener)
                return () => {
                    slot.subscribers.delete(listener)
                }
            }

            if (parent) {
                return parent.subscribe(key, listener)
            }

            throw new Error('Slot not found for subscribe')
        },
        createChild(childScope: Scope) {
            return createRunFrame(childScope, instance)
        },
    }

    return instance
}
