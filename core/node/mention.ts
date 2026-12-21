import {
    ErrorInModuleError,
    hasReferenceSlot,
    ReferenceSlot,
    RunFrame,
    StandaloneExpression,
    isStandaloneExpression,
    Token,
    YaksokError,
    ConstantReference,
    isConstantReference,
} from '@dalbit-yaksok/core'
import { Evaluable } from './base'

export class Mention extends Evaluable {
    constructor(
        private fileName: string,
        private instance: Evaluable,
        private moduleFrame: RunFrame,
        public override tokens: readonly Token[],
    ) {
        super()
    }

    get [ConstantReference]() {
        return (
            isConstantReference(this.instance) &&
            this.instance[ConstantReference]
        )
    }

    get [ReferenceSlot]() {
        return hasReferenceSlot(this.instance) && this.instance[ReferenceSlot]
    }

    get [StandaloneExpression](): boolean {
        return isStandaloneExpression(this.instance)
    }

    override get isNonAtomicOperand(): boolean {
        return this.instance.isNonAtomicOperand
    }

    override async execute(runFrame: RunFrame) {
        return executeMention(
            this.instance,
            runFrame,
            this.moduleFrame,
            this.fileName,
            this.tokens,
        )
    }

    override validate(): YaksokError[] {
        return this.instance.validate()
    }
}

export async function executeMention<T>(
    instance: { execute: (frame: RunFrame) => Promise<T> },
    runFrame: RunFrame,
    moduleFrame: RunFrame,
    name: string,
    tokens: readonly Token[],
): Promise<T> {
    const member = hasReferenceSlot(instance)
        ? instance[ReferenceSlot]
        : undefined
    try {
        return await instance.execute({
            ...runFrame,
            get: (key) =>
                key === member ? moduleFrame.get(key) : runFrame.get(key),
        })
    } catch (error) {
        if (error instanceof YaksokError) {
            throw new ErrorInModuleError({
                child: error,
                resource: { fileName: name },
                tokens,
            })
        }
        throw error
    }
}
