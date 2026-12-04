import {
    ErrorInModuleError,
    Node,
    ReferenceSlot,
    RunFrame,
    SlotKey,
    Token,
    YaksokError,
    hasReferenceSlot,
} from '@dalbit-yaksok/core'
import { Evaluable, EvaluableCapability, EvaluableObject } from './base'

export class Mention extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    constructor(
        private fileName: string,
        private instance: EvaluableObject,
        private moduleSlotKey: SlotKey,
        public override tokens: Token[],
    ) {
        super()
    }

    async execute(runFrame: RunFrame) {
        // try {
        //     if (!hasReferenceSlot(this.instance)) {
        return await this.instance.execute(runFrame)
        //             }
        //
        //             const moduleValue = runFrame.get(this.moduleSlotKey)
        //
        //             if (!isMentionable(moduleValue)) {
        //                 throw new Error(
        //                     '모듈 슬롯의 값이 멘션할 수 있는 값이 아닙니다.',
        //                 )
        //             }
        //
        //             const moduleFrame = moduleValue[Mentionable].frame
        //
        //             const childFrame = runFrame.createChild(this.instance.scope)
        //             const reference = moduleFrame.get(this.instance[ReferenceSlot])
        //
        //             childFrame.set(this.instance[ReferenceSlot], reference)
        //             return await this.instance.execute(childFrame)
        //         } catch (e) {
        //             if (e instanceof YaksokError) {
        //                 throw new ErrorInModuleError({
        //                     child: e,
        //                     resource: {
        //                         fileName: this.fileName,
        //                     },
        //                     tokens: this.tokens,
        //                 })
        //             }
        //
        //             throw e
        //         }
    }

    override validate(): YaksokError[] {
        return this.instance.validate()
    }
}
