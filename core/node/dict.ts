import {
    BrokenBracketError,
    Evaluable,
    Expression,
    IndexedValue,
    Token,
    ValueType,
    YaksokError,
    RunFrame,
} from '@dalbit-yaksok/core'
import { blue } from '../util/terminal.ts'

export class DictLiteral extends Evaluable {
    static override friendlyName = '사전'

    constructor(
        private entries: Map<string | number, Evaluable>,
        public closingBrace: Expression | null,
        public override tokens: Token[] = [],
    ) {
        super()
    }

    override validate(): YaksokError[] {
        const errors = this.entries
            .values()
            .flatMap((value) => value.validate())
            .toArray()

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
