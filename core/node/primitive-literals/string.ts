import {
    Evaluable,
    EvaluableCapability,
    EvaluableObject,
    Expression,
    Node,
    PlusOperator,
    RunFrame,
    StringValue,
    Token,
    UnexpectedCharError,
    ValueType,
    YaksokError,
    evaluate,
    isEvaluable,
} from '@dalbit-yaksok/core'

export class StringStaticPart extends Expression {
    static override friendlyName = '문자'

    override validate(): YaksokError[] {
        return this.tokens
            .filter((t) => t.value.includes('\n'))
            .map(
                () =>
                    new UnexpectedCharError({
                        scope: this.scope,
                        node: this,
                        resource: {
                            parts: '문자열',
                            char: '줄바꿈',
                        },
                    }),
            )
    }
}

export class StringPartSequence extends Node implements EvaluableObject {
    public subnode: (StringStaticPart | EvaluableObject | Expression)[]

    get [Evaluable](): EvaluableCapability {
        return {
            getValue: async (_evaluate, runFrame) => this.execute(runFrame),
        }
    }

    static override friendlyName = '문자'

    constructor(
        content: (StringStaticPart | EvaluableObject | Expression)[],
        public override tokens: Token[],
    ) {
        super()
        this.subnode = content
    }

    async execute(runFrame: RunFrame): Promise<ValueType> {
        const parts = await Promise.all(
            this.subnode.slice(1, -1).map(async (n): Promise<ValueType> => {
                if (n instanceof StringStaticPart) {
                    return new StringValue(n.value)
                }

                if (isEvaluable(n)) {
                    return await evaluate(n, runFrame)
                }

                return new StringValue('')
            }),
        )

        const result = parts.reduce<Promise<ValueType>>(
            async (acc, current) => {
                return await new PlusOperator(runFrame.scope, []).call(
                    () => Promise.resolve(acc),
                    () => Promise.resolve(current.toStringValue()),
                )
            },
            Promise.resolve(new StringValue('')),
        )

        return result
    }

    public static isBroken(content: (Expression | EvaluableObject)[]): boolean {
        return content.some(
            (p, index) =>
                p instanceof Expression &&
                (p.value === "'" || p.value === '"') &&
                index !== 0 &&
                index !== content.length - 1,
        )
    }

    public override validate(): YaksokError[] {
        return this.subnode.slice(1, -1).flatMap((n) => n.validate())
    }
}
