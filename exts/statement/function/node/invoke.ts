import {
    Evaluable,
    Token,
    Scope,
    ValueType,
    assertValidReturnValue,
    ErrorInFFIExecution,
    ErrorOccurredWhileRunningFFIExecution,
    YaksokError,
    EmptyValue,
    SlotKey,
    RunFrame,
    Runnable,
    isRunnable,
    ReferenceSlot,
} from '@dalbit-yaksok/core'

export class FunctionInvoke extends Evaluable {
    static override friendlyName = '약속 사용하기'

    public [ReferenceSlot]: SlotKey

    constructor(
        public override scope: Scope,
        referenceSlot: SlotKey,
        public readonly args: Map<SlotKey, Evaluable>,
        public override tokens: Token[],
    ) {
        super()
        this[ReferenceSlot] = referenceSlot
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        const evaluatedArgument = new Map(
            await Promise.all(
                this.args
                    .entries()
                    .map(
                        async ([k, v]) =>
                            [k, await v.execute(runFrame)] as [
                                SlotKey,
                                ValueType,
                            ],
                    ),
            ),
        )

        const runnable = runFrame.get(this[ReferenceSlot])

        if (!isRunnable(runnable)) {
            throw '예?'
        }

        try {
            const returnValue =
                (await runnable[Runnable].run(evaluatedArgument)) ||
                new EmptyValue()

            assertValidReturnValue(
                returnValue,
                this.tokens,
                runnable[Runnable].name,
            )

            return returnValue
        } catch (error) {
            if (error instanceof ErrorInFFIExecution) {
                const errorInstance = new ErrorOccurredWhileRunningFFIExecution(
                    {
                        child: error,
                        tokens: this.tokens,
                        ffiName: runnable[Runnable].name,
                    },
                )

                throw errorInstance
            }

            if (error instanceof YaksokError) {
                if (!error.tokens) {
                    error.tokens = this.tokens
                }
            }

            throw error
        }
    }

    override validate(): YaksokError[] {
        return this.args
            .values()
            .flatMap((value) => value.validate())
            .toArray()
            .concat(this.parsingErrors)
    }
}
