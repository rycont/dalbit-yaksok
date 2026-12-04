import {
    ObjectValue,
    type ValueType,
    type RunnableObject,
    RunnableCapability,
    Runnable,
    RunFrame,
    SlotKey,
    type CallParameter,
} from '@dalbit-yaksok/core'

export class FFIObject extends ObjectValue implements RunnableObject {
    public [Runnable]: RunnableCapability

    constructor(
        name: string,
        code: string,
        runtime: string,
        declaredFrame: RunFrame,
        parameters: readonly CallParameter[] = [],
    ) {
        super()

        this[Runnable] = {
            name,
            parameters,
            async run(args: Map<SlotKey, ValueType>): Promise<ValueType> {
                const result = await declaredFrame.scope.session.runFFI(
                    runtime,
                    code,
                    args,
                    declaredFrame,
                )

                return result
            },
        }
    }
}
