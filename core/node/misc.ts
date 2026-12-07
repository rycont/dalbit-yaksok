import {
    Evaluable,
    StringValue,
    Token,
    ValueType,
    YaksokError,
    RunFrame,
} from '@dalbit-yaksok/core'

export class TypeOf extends Evaluable<Evaluable> {
    static override friendlyName = '값 종류'

    constructor(
        value: Evaluable,
        public override tokens: Token[],
    ) {
        super()
        this.subnode = value
    }

    override async execute(runFrame: RunFrame): Promise<StringValue> {
        const evaluated = await this.subnode.execute(runFrame)

        return new StringValue(
            (evaluated.constructor as typeof ValueType).friendlyName,
        )
    }

    override validate(): YaksokError[] {
        return this.subnode.validate()
    }
}
