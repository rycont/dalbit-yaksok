import {
    Evaluable,
    IndexedValue,
    Token,
    ValueType,
    YaksokError,
    RunFrame,
} from '@dalbit-yaksok/core'

export interface DictEntry {
    key: string | number
    value: Evaluable
}

export class DictLiteral extends Evaluable<Evaluable[]> {
    static override friendlyName = '사전'

    private readonly keys: (string | number)[]

    constructor(
        entries: readonly DictEntry[],
        public override tokens: Token[] = [],
    ) {
        super()
        this.keys = entries.map(({ key }) => key)
        this.subnode = entries.map(({ value }) => value)
    }

    override validate(): YaksokError[] {
        return this.subnode
            .flatMap((value) => value.validate())
            .concat(this.parsingErrors)
    }

    override async execute(runFrame: RunFrame): Promise<ValueType> {
        const evaluatedEntries = new Map(
            await Promise.all(
                this.subnode.map(
                    async (value, index) =>
                        [
                            this.keys[index],
                            await value.execute(runFrame),
                        ] as const,
                ),
            ),
        )

        const value = new IndexedValue(evaluatedEntries)
        return value
    }
}
