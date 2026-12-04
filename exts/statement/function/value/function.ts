import {
    Block,
    EmptyValue,
    IndexKeyNotFoundError,
    IndexedValue,
    NumberValue,
    ObjectValue,
    RunFrame,
    Runnable,
    RunnableCapability,
    RunnableObject,
    SlotKey,
    ValueType,
    YaksokError,
    type Scope,
} from '@dalbit-yaksok/core'
import { MissingRequiredArgumentError } from '../error/missing-required'
import { ReturnSignal } from '../signal.ts'
import { getParameterSlot, isParameterGroupSlot } from '../slot'

const DEFAULT_RETURN_VALUE = new NumberValue(0)

export class FunctionObject extends ObjectValue implements RunnableObject {
    static override friendlyName = '약속'
    public [Runnable]: RunnableCapability

    constructor(
        name: string | null,
        body: Block,
        declaredFrame: RunFrame,
        parameterScope?: Scope,
        parameters: readonly SlotKey[] = [],
    ) {
        super()
        this[Runnable] = {
            name,
            parameterScope,
            parameters,
            async run(args: Map<SlotKey, ValueType>): Promise<ValueType> {
                try {
                    const parameterFrame = parameterScope
                        ? declaredFrame.createChild(parameterScope)
                        : declaredFrame.createChild(body.scope)

                    for (const [slotKey, value] of args) {
                        const slot = parameterScope?.slots.get(slotKey)
                        if (!isParameterGroupSlot(slot)) {
                            parameterFrame.set(slotKey, value)
                            continue
                        }

                        if (!(value instanceof IndexedValue)) {
                            const error = new YaksokError({})
                            error.message =
                                '여러 매개변수에 나눠 넣으려면 인덱스로 값을 꺼낼 수 있는 인자가 필요해요.'
                            throw error
                        }

                        const missing: string[] = []
                        for (const [index, key] of slot.members.entries()) {
                            const member = getParameterSlot(parameterScope, key)
                            try {
                                parameterFrame.set(key, value.getItem(index))
                            } catch (error) {
                                if (!(error instanceof IndexKeyNotFoundError)) {
                                    throw error
                                }
                                if (member.optional) {
                                    parameterFrame.set(key, new EmptyValue())
                                } else {
                                    missing.push(member.name)
                                }
                            }
                        }
                        if (missing.length > 0) {
                            throw new MissingRequiredArgumentError({
                                resource: { names: missing },
                                scope: body.scope,
                            })
                        }
                    }

                    const localFrame = parameterScope
                        ? parameterFrame.createChild(body.scope)
                        : parameterFrame
                    await body.execute(localFrame)
                } catch (e) {
                    if (e instanceof ReturnSignal) {
                        return e.value || DEFAULT_RETURN_VALUE
                    }

                    throw e
                }

                return DEFAULT_RETURN_VALUE
            },
        }
    }
}
