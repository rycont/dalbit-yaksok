import {
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    Node,
    RunFrame,
    StringValue,
    Token,
    ValueType,
    YaksokError,
} from '@dalbit-yaksok/core'

export class EOL extends Node {
    static override friendlyName = '줄바꿈'

    constructor(public override tokens: Token[]) {
        super()
    }

    override validate(): YaksokError[] {
        return []
    }
}

export class TypeOf extends Node implements EvaluableObject {
    public subnode: EvaluableObject

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '값 종류'

    constructor(
        value: EvaluableObject,
        public override tokens: Token[],
    ) {
        super()
        this.subnode = value
    }

    async execute(runFrame: RunFrame): Promise<StringValue> {
        const evaluated = await this.subnode.execute(runFrame)

        return new StringValue(
            (evaluated.constructor as typeof ValueType).friendlyName,
        )
    }

    override validate(): YaksokError[] {
        return this.subnode.validate()
    }
}
