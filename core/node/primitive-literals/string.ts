import {
    Evaluable,
    RunFrame,
    StringValue,
    Token,
    ValueType,
    YaksokError,
} from '@dalbit-yaksok/core'

export class StringLiteral extends Evaluable {
    static override friendlyName = '문자'

    constructor(
        private content: (string | Evaluable)[],
        public override tokens: Token[],
    ) {
        super()
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        const parts = await Promise.all(
            this.content.map(async (n) => {
                if (typeof n === 'string') {
                    return n
                }

                return (await n.execute(runFrame)).toStringValue().value
            }),
        )

        const result = new StringValue(parts.join(''))
        return result
    }

    public override validate(): YaksokError[] {
        return this.content.flatMap((n) =>
            n instanceof Evaluable ? n.validate() : [],
        )
    }
}
