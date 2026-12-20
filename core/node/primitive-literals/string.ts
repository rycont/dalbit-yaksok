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
    isEvaluable,
} from '@dalbit-yaksok/core'

export class StringLiteral extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '문자'

    constructor(
        private content: (Token | EvaluableObject)[],
        public override tokens: Token[],
    ) {
        super()
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        const parts = await Promise.all(
            this.content.map(async (n) => {
                if (isEvaluable(n)) {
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
                if (isEvaluable(n)) {
                    return n.validate()
                } else {
                    return []
                }
            })
            .concat(this.parsingErrors)
    }
}
