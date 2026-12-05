import {
    CannotParseError,
    MissingEvaluable,
    NotDefinedIdentifierError,
    ReferenceSlot,
    RunFrame,
    Scope,
    SlotKey,
    ValueType,
    YaksokError,
    type Token,
} from '@dalbit-yaksok/core'

export type SubnodeScheme =
    | Record<string, Node>
    | Map<string, Node>
    | Node[]
    | Node
    | null

export class Node<SubnodeShape extends SubnodeScheme = SubnodeScheme> {
    public tokens: Token[] = []
    public parsingErrors: YaksokError[] = []

    public subnode!: SubnodeShape
    public value?: string
    public scope!: Scope

    static friendlyName = '노드'

    constructor() {}

    validate(): YaksokError[] {
        throw new Error(`${this.getNodeTypeName()} has no validate method`)
    }

    toPrint(): string {
        throw new Error(`${this.getNodeTypeName()} has no toPrint method`)
    }

    get isNonAtomicOperand(): boolean {
        return false
    }

    protected getNodeTypeName(): string {
        return (this.constructor as typeof Node).friendlyName || '노드'
    }
}

export const Evaluable = Symbol('Evaluable')

export interface EvaluateOptions {
    subscribe?: boolean
}

export interface TrackingContext {
    track(runFrame: RunFrame, slotKey: SlotKey): void
}

export type EvaluateFn = (
    node: EvaluableObject,
    optionsOrFrame?: EvaluateOptions | RunFrame,
) => Promise<ValueType>

export interface EvaluableCapability {
    getValue: (
        evaluate: EvaluateFn,
        runFrame: RunFrame,
        tracker?: TrackingContext,
    ) => Promise<ValueType>
}

export interface EvaluableObject extends Node {
    readonly [Evaluable]: EvaluableCapability
    execute(runFrame: RunFrame): Promise<ValueType>
}

export function isEvaluable(value: unknown): value is EvaluableObject {
    return typeof value === 'object' && value !== null && Evaluable in value
}

function isEvaluateOptions(
    value: EvaluateOptions | RunFrame | undefined,
): value is EvaluateOptions {
    return (
        typeof value === 'object' &&
        value !== null &&
        !('get' in value && 'set' in value && 'scope' in value)
    )
}

export async function evaluate(
    node: EvaluableObject,
    runFrame: RunFrame,
    options?: EvaluateOptions,
    tracker?: TrackingContext,
): Promise<ValueType> {
    const activeTracker = options?.subscribe === false ? undefined : tracker

    const boundEvaluate: EvaluateFn = (child, optionsOrFrame) => {
        if (isEvaluateOptions(optionsOrFrame)) {
            return evaluate(child, runFrame, optionsOrFrame, activeTracker)
        }
        return evaluate(child, optionsOrFrame ?? runFrame, undefined, activeTracker)
    }

    return node[Evaluable].getValue(boundEvaluate, runFrame, activeTracker)
}

export class IncompleteEvaluable extends Node implements EvaluableObject {
    public override parsingErrors: YaksokError[] = []

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async () => {
                throw new Error('IncompleteEvaluable cannot be evaluated')
            },
        }
    }

    execute(_runFrame: RunFrame): Promise<ValueType> {
        throw new Error('IncompleteEvaluable cannot be evaluated')
    }

    constructor(
        public override subnode: Node[],
        public override tokens: Token[] = subnode.flatMap((n) => n.tokens),
    ) {
        super()
    }

    override validate() {
        if (this.parsingErrors.length > 0) {
            return this.parsingErrors
        }
        return this.subnode
            .flatMap((s) => s.parsingErrors)
            .concat([
                new CannotParseError({
                    scope: this.scope,
                    tokens: this.tokens,
                }),
            ])
    }
}

export class EmptyEvaluable extends Node implements EvaluableObject {
    public part!: string
    public assist!: string

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async () => {
                throw new Error('EmptyEvaluable cannot be evaluated')
            },
        }
    }

    execute(_runFrame: RunFrame): Promise<ValueType> {
        throw new Error('EmptyEvaluable cannot be evaluated')
    }

    constructor(public override scope: Scope) {
        super()
    }

    override validate(): YaksokError[] {
        return [new MissingEvaluable(this.part, this.assist, this.tokens)]
    }
}

export class Identifier extends Node implements EvaluableObject {
    static override friendlyName = '식별자'
    public [ReferenceSlot]!: SlotKey | null

    constructor(
        public override scope: Scope,
        slotKey: SlotKey | null,
        public override value: string,
        public override tokens: Token[],
    ) {
        super()
        this[ReferenceSlot] = slotKey
    }

    toPrint(): string {
        return this.value
    }

    execute(runFrame: RunFrame): Promise<ValueType> {
        return evaluate(this, runFrame)
    }

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame, tracker) => {
                if (!this[ReferenceSlot]) {
                    throw this.validate()[0]
                }

                tracker?.track(runFrame, this[ReferenceSlot])
                return runFrame.get(this[ReferenceSlot])
            },
        }
    }

    override validate(): YaksokError[] {
        if (this[ReferenceSlot] && this.scope.slots.has(this[ReferenceSlot])) {
            return []
        }

        return [
            new NotDefinedIdentifierError({
                resource: {
                    name: this.value,
                },
                scope: this.scope,
                tokens: this.tokens,
            }),
        ]
    }
}

export class Operator extends Node implements OperatorNode {
    static override friendlyName = '연산자'

    // 피연산자 개수다. 이항 연산자는 2, `아니다` 같은 단항 연산자는 1이다.
    // Formula는 이 개수만큼 스택에서 피연산자를 꺼낸다.
    public arity: 1 | 2 = 2

    // 수식이 항 나열을 다시 조립할 때 쓰는 우선순위와 결합 방향. 값이 클수록 먼저 묶인다.
    // 각 연산자가 자기 값을 정하고 Formula는 숫자만 비교한다.
    public precedence = -1
    public rightAssociative = false

    constructor(
        public override value: string,
        public override tokens: Token[],
        scope?: Scope,
    ) {
        super()
        if (scope) {
            this.scope = scope
        }
    }

    toPrint(): string {
        return this.value
    }

    async call(
        _left: () => Promise<ValueType>,
        _right: () => Promise<ValueType>,
    ): Promise<ValueType> {
        throw new Error(`${this.getNodeTypeName()} has no call method`)
    }

    override validate(): YaksokError[] {
        return []
    }
}

export interface OperatorNode {
    call(
        left: () => Promise<ValueType>,
        right: () => Promise<ValueType>,
    ): Promise<ValueType>
}

export type OperatorClass = {
    new (...args: any[]): OperatorNode
}

export class Expression<
    LeavesType extends SubnodeScheme = SubnodeScheme,
> extends Node<LeavesType> {
    static override friendlyName = '표현식'

    constructor(
        public override value: string,
        public override tokens: Token[],
    ) {
        super()
    }

    toPrint(): string {
        return this.value
    }

    override validate(): YaksokError[] {
        return this.parsingErrors
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
