import {
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    IndexedValue,
    Node,
    RunFrame,
    Token,
    ValueType,
    YaksokError,
} from '@dalbit-yaksok/core'

export class DictLiteral extends Node implements EvaluableObject {
    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '사전'

    constructor(
        private entries: Map<string | number, EvaluableObject>,
        public override tokens: Token[] = [],
    ) {
        super()
    }

    override validate(): YaksokError[] {
        const errors = this.entries
            .values()
            .flatMap((value) => value.validate())
            .toArray()

        return errors.concat(this.parsingErrors)
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        const evaluatedEntries = new Map(
            await Promise.all(
                this.entries
                    .entries()
                    .map(
                        async ([key, value]) =>
                            [key, await value.execute(runFrame)] as const,
                    ),
            ),
        )

        const value = new IndexedValue(evaluatedEntries)
        return value
    }
}
