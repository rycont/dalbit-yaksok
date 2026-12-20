import {
    ObjectValue,
    YaksokError,
    renderErrorString,
    Runnable,
    RunnableCapability,
    isRunnable,
    SlotKey,
    RunFrame,
} from '@dalbit-yaksok/core'
import { FunctionSlot } from '../slot'

export class EventSubscriptionObject extends ObjectValue {
    public [Runnable]: RunnableCapability

    constructor(
        eventId: string,
        callbackSlotKey: SlotKey,
        slotKey: SlotKey,
        declaredFrame: RunFrame,
    ) {
        super()

        this[Runnable] = {
            name: eventId,
            parameterScope: declaredFrame.scope,
            parameters: (declaredFrame.scope.slots.get(slotKey) as FunctionSlot)
                .parameters,
            run(args): Promise<void> {
                const session = declaredFrame.scope.session

                const callback = args.get(callbackSlotKey)

                if (!isRunnable(callback)) {
                    throw '왜그러세요..'
                }

                const argsWithReadableName = new Map(
                    args
                        .entries()
                        .flatMap(([k, v]) =>
                            k.description ? [[k.description, v]] : [],
                        ),
                )

                session.aliveListeners.push(
                    new Promise<void>((resolve) => {
                        session.eventCreation.pub(eventId, [
                            argsWithReadableName,
                            async () => {
                                try {
                                    await callback[Runnable].run(new Map())
                                } catch (e) {
                                    if (e instanceof YaksokError) {
                                        session.stderr(renderErrorString(e), e)
                                    }

                                    resolve()
                                }
                            },
                            () => {
                                resolve()
                            },
                            declaredFrame,
                        ])
                    }),
                )

                return Promise.resolve()
            },
        }
    }
}
