import {
    BooleanValue,
    EmptyValue,
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    Node,
    NumberValue,
    RunFrame,
    Token,
    YaksokError,
} from '@dalbit-yaksok/core'

export class NumberLiteral extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '숫자'

    constructor(
        private content: number,
        public override tokens: Token[],
    ) {
        super()
    }

    execute(_runFrame: RunFrame): Promise<NumberValue> {
        return Promise.resolve(new NumberValue(this.content))
    }

    toPrint(): string {
        return this.content.toString()
    }

    toNumber(): number {
        return this.content
    }

    override validate(): YaksokError[] {
        return []
    }
}
export class BooleanLiteral extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '참거짓'

    constructor(
        private content: boolean,
        public override tokens: Token[],
    ) {
        super()
    }

    execute(_runFrame: RunFrame): Promise<BooleanValue> {
        return Promise.resolve(new BooleanValue(this.content))
    }

    toPrint(): string {
        return this.content ? '참' : '거짓'
    }

    override validate(): YaksokError[] {
        return []
    }
}

export class EmptyLiteral extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '비어있음'

    constructor(public override tokens: Token[] = []) {
        super()
    }

    toPrint(): string {
        return EmptyLiteral.friendlyName
    }

    execute(_runFrame: RunFrame): Promise<EmptyValue> {
        return Promise.resolve(new EmptyValue())
    }

    override validate(): YaksokError[] {
        return []
    }
}
