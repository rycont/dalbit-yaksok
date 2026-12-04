import {
    BrokenBracketError,
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    Expression,
    IndexedValue,
    Node,
    RunFrame,
    Token,
    ValueType,
    YaksokError,
} from '@dalbit-yaksok/core'
import { blue } from '../util/terminal.ts'

export class KeyValuePair extends Expression<EvaluableObject> {
    static override friendlyName = '키-값 쌍'

    constructor(
        public key: string | number,
        entry: EvaluableObject,
        public override tokens: Token[] = [],
    ) {
        super(String(key), tokens)
        this.subnode = entry
    }
}

export class KeyValuePairSequence extends Expression<KeyValuePair[]> {
    static override friendlyName = '키-값 쌍 목록'

    constructor(
        pairs: KeyValuePair[],
        public override tokens: Token[] = [],
    ) {
        super('키-값 쌍 목록', tokens)
        this.subnode = pairs
    }
}

export class DictLiteral extends Node implements EvaluableObject {
    public subnode: KeyValuePair[]

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '사전'

    constructor(
        pairs: KeyValuePair[],
        public closingBrace: Expression | null,
        public override tokens: Token[] = [],
    ) {
        super()
        this.subnode = pairs
    }

    override validate(): YaksokError[] {
        const errors = this.subnode.flatMap((pair) => pair.subnode.validate())

        const bracketErrors = this.closingBrace
            ? []
            : [
                  new BrokenBracketError({
                      resource: {
                          message: `사전에는 닫는 괄호가 필요해요. ${blue('}')}로 사전을 닫아주세요.`,
                      },
                      node: this,
                      scope: this.scope,
                  }),
              ]

        return errors.concat(bracketErrors)
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        const evaluatedEntries = new Map(
            await Promise.all(
                this.subnode.map(
                    async (pair) =>
                        [
                            pair.key,
                            await pair.subnode.execute(runFrame),
                        ] as const,
                ),
            ),
        )

        const value = new IndexedValue(evaluatedEntries)
        return value
    }
}
