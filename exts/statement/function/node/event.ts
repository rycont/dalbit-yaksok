import {
    Block,
    Evaluable,
    Token,
    YaksokError,
    Scope,
    Statement,
    RunFrame,
    ReferenceSlot,
    SlotKey,
    ValueType,
    isRunnable,
    Runnable,
} from '@dalbit-yaksok/core'
import { FunctionObject } from '../value/function'

export class SubscribeEvent implements Statement {
    static friendlyName = '이벤트 구독하기'
    public parsingErrors: YaksokError[] = []

    public [ReferenceSlot]: SlotKey

    constructor(
        public scope: Scope,
        referenceSlot: SlotKey,
        private callbackSlotKey: SlotKey,
        private readonly body: Block,
        private readonly args: Map<SlotKey, Evaluable>,
        public readonly tokens: Token[],
    ) {
        this[ReferenceSlot] = referenceSlot
    }

    async execute(runFrame: RunFrame): Promise<void> {
        const event = runFrame.get(this[ReferenceSlot])

        if (!isRunnable(event)) {
            throw ''
        }

        const argsWithBodySymbol = new Map(
            await Promise.all(
                this.args
                    .entries()
                    .map(
                        async ([key, value]): Promise<[SlotKey, ValueType]> => [
                            key,
                            await value.execute(runFrame),
                        ],
                    ),
            ),
        )
        argsWithBodySymbol.set(
            this.callbackSlotKey,
            new FunctionObject(null, this.body, runFrame, runFrame.scope),
        )

        void event[Runnable].run(argsWithBodySymbol)
    }

    validate(): YaksokError[] {
        return this.args
            .values()
            .flatMap((value) => value.validate())
            .toArray()
            .concat(this.parsingErrors, this.body.validate())
    }
}
