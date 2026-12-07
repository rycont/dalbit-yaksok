import {
    ErrorInModuleError,
    ConstantReference,
    hasConstantReference,
    hasReferenceSlot,
    ReferenceSlot,
    RunFrame,
    StandaloneExpression,
    isStandaloneExpression,
    Token,
    YaksokError,
} from '@dalbit-yaksok/core'
import { Evaluable } from './base'

export class Mention extends Evaluable {
    constructor(
        private fileName: string,
        private instance: Evaluable,
        private moduleFrame: RunFrame,
        public override tokens: Token[],
    ) {
        super()
    }

    get [StandaloneExpression](): boolean {
        return isStandaloneExpression(this.instance)
    }

    get [ConstantReference]() {
        return hasConstantReference(this.instance)
            ? this.instance[ConstantReference]
            : undefined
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
    tokens: Token[],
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
