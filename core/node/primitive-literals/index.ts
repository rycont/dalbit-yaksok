import {
    BooleanValue,
    Evaluable,
    NumberValue,
    Token,
    YaksokError,
    EmptyValue,
    RunFrame,
} from '@dalbit-yaksok/core'

export class NumberLiteral extends Evaluable<null, NumberValue> {
    static override friendlyName = '숫자'

    constructor(
        private content: number,
        public override tokens: readonly Token[],
    ) {
        super()
    }

    override execute(runFrame: RunFrame): Promise<NumberValue> {
        return Promise.resolve(new NumberValue(this.content))
    }

    override toPrint(): string {
        return this.content.toString()
    }

    toNumber(): number {
        return this.content
    }

    override validate(): YaksokError[] {
        return []
    }
}
export class BooleanLiteral extends Evaluable {
    static override friendlyName = '참거짓'

    constructor(
        private content: boolean,
        public override tokens: readonly Token[],
    ) {
        super()
    }

    override execute(runFrame: RunFrame): Promise<BooleanValue> {
        return Promise.resolve(new BooleanValue(this.content))
    }

    override toPrint(): string {
        return this.content ? '참' : '거짓'
    }

    override validate(): YaksokError[] {
        return []
    }
}

export class EmptyLiteral extends Evaluable {
    static override friendlyName = '비어있음'

    constructor(public override tokens: readonly Token[] = []) {
        super()
    }

    override toPrint(): string {
        return EmptyLiteral.friendlyName
    }

    override execute(runFrame: RunFrame): Promise<EmptyValue> {
        return Promise.resolve(new EmptyValue())
    }

    override validate(): YaksokError[] {
        return []
    }
}
