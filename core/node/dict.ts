import {
    Evaluable,
    IndexedValue,
    Token,
    ValueType,
    YaksokError,
    RunFrame,
} from '@dalbit-yaksok/core'

export class DictLiteral extends Evaluable {
    static override friendlyName = '사전'

    constructor(
        private entries: Map<string | number, Evaluable>,
        public override tokens: readonly Token[] = [],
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

    override async execute(runFrame: RunFrame): Promise<ValueType> {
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
