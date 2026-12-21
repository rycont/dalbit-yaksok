import {
    Scope,
    ValueType,
    YaksokError,
    type Token,
    RunFrame,
    SlotKey,
    NotDefinedIdentifierError,
    CannotParseError,
    ReferenceSlot,
    MissingEvaluable,
    ConstantReference,
} from '@dalbit-yaksok/core'

export type SubnodeScheme =
    | Record<string, Node>
    | Map<string, Node>
    | Node[]
    | Node
    | null

export class Node<SubnodeShape extends SubnodeScheme = SubnodeScheme> {
    public tokens: readonly Token[] = []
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

    protected getNodeTypeName(): string {
        return (this.constructor as typeof Node).friendlyName || '노드'
    }
}

export class Evaluable<
    LeavesType extends SubnodeScheme = SubnodeScheme,
    T extends ValueType = ValueType,
> extends Node<LeavesType> {
    static override friendlyName = '값이 있는 노드'

    get isNonAtomicOperand(): boolean {
        return false
    }

    execute(_runFrame: RunFrame): Promise<T> {
        throw new Error(`${this.getNodeTypeName()} has no execute method`)
    }
}

export class IncompleteEvaluable extends Evaluable<Node[]> {
    public override parsingErrors: YaksokError[] = []

    constructor(
        public override subnode: Node[],
        public override tokens: readonly Token[] = subnode.flatMap(
            (n) => n.tokens,
        ),
    ) {
        super()
    }

    override validate() {
        if (0 < this.parsingErrors.length) {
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

export class EmptyEvaluable extends Evaluable {
    public part!: string
    public assist!: string

    constructor(public override scope: Scope) {
        super()
    }

    override validate(): YaksokError[] {
        return [new MissingEvaluable(this.part, this.assist, this.tokens)]
    }
}

export class Identifier extends Evaluable {
    static override friendlyName = '식별자'

    public [ReferenceSlot]!: SlotKey | null

    constructor(
        public override scope: Scope,
        slotKey: SlotKey | null,
        public override value: string,
        public override tokens: readonly Token[],
        private readonly isFinalized: boolean,
    ) {
        super()
        this[ReferenceSlot] = slotKey
    }

    get [ConstantReference]() {
        return this.isFinalized
            ? {
                  slotKey: this[ReferenceSlot],
                  scope: this.scope,
              }
            : null
    }

    override toPrint(): string {
        return this.value
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        if (!this[ReferenceSlot]) {
            throw this.validate()[0]
        }

        return runFrame.get(this[ReferenceSlot])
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
        public override tokens: readonly Token[],
        scope?: Scope,
    ) {
        super()
        if (scope) {
            this.scope = scope
        }
    }

    override toPrint(): string {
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
        public override tokens: readonly Token[],
    ) {
        super()
    }

    override toPrint(): string {
        return this.value
    }

    override validate(): YaksokError[] {
        return this.parsingErrors
    }

    public injectParsingError(parsingError: YaksokError) {
        this.parsingErrors.push(parsingError)
    }
}
