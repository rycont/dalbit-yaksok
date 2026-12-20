import {
    Block,
    Token,
    Scope,
    YaksokError,
    Statement,
    StatementCapability,
    StatementObject,
    RunFrame,
    SlotKey,
} from '@dalbit-yaksok/core'
import { FFIObject } from '../value/ffi'
import { FunctionObject } from '../value/function'
import { EventSubscriptionObject } from '../value/event'
import { isFunctionSlot } from '../slot'

export class DeclareFunction implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    static friendlyName = '새 약속 만들기'

    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        private slotKey: SlotKey,
        private body: Block,
        public tokens: Token[],
    ) {}

    execute(runFrame: RunFrame) {
        const slot = this.scope.slots.get(this.slotKey)

        if (!slot || !isFunctionSlot(slot)) {
            throw 'Invalid Runnable Slot'
        }

        const runnable = new FunctionObject(
            slot.name,
            this.body,
            runFrame,
            slot.parameterScope,
            slot.parameters,
        )

        runFrame.set(this.slotKey, runnable)
        return Promise.resolve()
    }

    validate() {
        return this.parsingErrors
    }
}

export class DeclareFFI implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    static friendlyName = '번역 만들기'

    constructor(
        public scope: Scope,
        private name: string,
        private slotKey: SlotKey,
        public runtime: string,
        public body: string,
        public tokens: Token[],
        private parameterScope: Scope,
        private parameters: readonly SlotKey[],
    ) {}

    public parsingErrors: YaksokError[] = []

    execute(runFrame: RunFrame): Promise<void> {
        try {
            const runnable = new FFIObject(
                this.name,
                this.body,
                this.runtime,
                runFrame,
                this.parameterScope,
                this.parameters,
            )

            runFrame.set(this.slotKey, runnable)
            return Promise.resolve()
        } catch (e) {
            if (e instanceof YaksokError && !e.tokens) {
                e.tokens = this.tokens
            }

            throw e
        }
    }

    validate(): YaksokError[] {
        return this.parsingErrors
    }
}

export class DeclareEvent implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    static friendlyName = '새 이벤트 만들기'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        private eventId: string,
        private slotKey: SlotKey,
        private callbackSlotKey: SlotKey,
        public tokens: Token[],
    ) {}

    execute(runFrame: RunFrame): Promise<void> {
        runFrame.set(
            this.slotKey,
            new EventSubscriptionObject(
                this.eventId,
                this.callbackSlotKey,
                this.slotKey,
                runFrame,
            ),
        )

        return Promise.resolve()
    }

    validate(): YaksokError[] {
        return this.parsingErrors
    }
}
