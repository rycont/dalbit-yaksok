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
        private content: (Token | Evaluable)[],
        public override tokens: readonly Token[],
    ) {
        super()
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        const parts = await Promise.all(
            this.content.map(async (n) => {
                if (n instanceof Evaluable) {
                    return (await n.execute(runFrame)).toStringValue().value
                }

                return n.value
            }),
        )

        const result = new StringValue(parts.join(''))
        return result
    }

    public override validate(): YaksokError[] {
        for (const e of this.parsingErrors) {
            e.scope ??= this.scope
            e.node ??= this
            e.tokens ??= this.tokens
        }

        return this.content
            .flatMap((n) => {
                if (n instanceof Evaluable) {
                    return n.validate()
                } else {
                    return []
                }
            })
            .concat(this.parsingErrors)
    }
}
