import {
    EmptyValue,
    ErrorInFFIExecution,
    ErrorOccurredWhileRunningFFIExecution,
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    Node,
    ReferenceSlot,
    RunFrame,
    Runnable,
    Scope,
    SlotKey,
    Token,
    ValueType,
    YaksokError,
    StandaloneExpression,
    NonAtomicOperandError,
    assertValidReturnValue,
    isRunnable,
} from '@dalbit-yaksok/core'
import { MissingRequiredArgumentError } from '../error/missing-required'
import { TooManyArgumentsError } from '../error/too-many-arguments'
import { getParameterSlot } from '../slot'

export class FunctionInvoke extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '약속 사용하기'

    public readonly [StandaloneExpression] = true
    public [ReferenceSlot]: SlotKey

    constructor(
        public override scope: Scope,
        referenceSlot: SlotKey,
        public readonly args: Map<SlotKey, EvaluableObject>,
        public override tokens: Token[],
    ) {
        super()
        this[ReferenceSlot] = referenceSlot
        for (const argument of args.values()) {
            if (argument.isNonAtomicOperand) {
                this.parsingErrors.push(
                    new NonAtomicOperandError(argument.tokens),
                )
            }
        }
    }

    override get isNonAtomicOperand(): boolean {
        return this.args.size > 0
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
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

export class CallValue extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '값 호출하기'

    public readonly [StandaloneExpression] = true

    constructor(
        private readonly target: EvaluableObject,
        private readonly args: EvaluableObject[],
        public override tokens: Token[],
    ) {
        super()
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        const target = await this.target.execute(runFrame)
        if (!isRunnable(target)) {
            const error = new YaksokError({ tokens: this.target.tokens })
            error.message = '호출할 수 있는 약속이 아니에요.'
            throw error
        }

        const callable = target[Runnable]
        const { parameterScope, parameters = [] } = callable
        if (this.args.length > parameters.length) {
            throw new TooManyArgumentsError({
                tokens: this.tokens,
                resource: {
                    expectedMax: parameters.length,
                    given: this.args.length,
                },
            })
        }

        const missing = parameters
            .slice(this.args.length)
            .map((key) => getParameterSlot(parameterScope, key))
            .filter((parameter) => !parameter.optional)
        if (missing.length > 0) {
            throw new MissingRequiredArgumentError({
                tokens: this.tokens,
                scope: runFrame.scope,
                resource: { names: missing.map((parameter) => parameter.name) },
            })
        }

        const args = new Map(
            await Promise.all(
                parameters.map(
                    async (key, index) =>
                        [
                            key,
                            (await this.args[index]?.execute(runFrame)) ??
                                new EmptyValue(),
                        ] as const,
                ),
            ),
        )
        const result = (await callable.run(args)) ?? new EmptyValue()
        assertValidReturnValue(result, this.tokens, callable.name)
        return result
    }

    override validate(): YaksokError[] {
        return this.target
            .validate()
            .concat(this.args.flatMap((arg) => arg.validate()))
    }
}
