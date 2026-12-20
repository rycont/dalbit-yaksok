import {
    EvaluableObject,
    RDRule,
    ReferenceSlot,
    RunFrame,
    Scope,
    SlotKey,
    Statement,
    StatementCapability,
    StatementObject,
    Token,
    UnparsableStatementError,
    YaksokError,
    hasReferenceSlot,
} from '@dalbit-yaksok/core'

export const StandaloneExpression = Symbol('StandaloneExpression')

export type StandaloneExpression = EvaluableObject & {
    readonly [StandaloneExpression]: true
}

export function isStandaloneExpression(
    expression: EvaluableObject,
): expression is StandaloneExpression {
    return (
        StandaloneExpression in expression &&
        expression[StandaloneExpression] === true
    )
}

export class Evaluator implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: async (runFrame) => this.execute(runFrame),
        }
    }
    public parsingErrors: YaksokError[] = []
    public [ReferenceSlot]?: SlotKey

    constructor(
        public scope: Scope,
        public evaluable: StandaloneExpression,
        public tokens: Token[],
    ) {
        if (hasReferenceSlot(evaluable)) {
            this[ReferenceSlot] = evaluable[ReferenceSlot]
        }
    }

    async execute(runFrame: RunFrame) {
        await this.evaluable.execute(runFrame)
    }

    validate() {
        return this.evaluable.validate()
    }

    static expressionFallback: RDRule = {
        name: '표현식 문장',
        factory(code, parse, scope) {
            const [line, lineConsumed] = code.consume()

            const parsed = parse.value(line.validTokens)

            if (isStandaloneExpression(parsed)) {
                return {
                    instance: new Evaluator(scope, parsed, line.validTokens),
                    consumed: lineConsumed,
                }
            }

            const errors = parsed.validate()
            const parsingErrors = errors.length
                ? errors
                : [
                      new UnparsableStatementError({
                          scope,
                          tokens: line.validTokens,
                      }),
                  ]

            return {
                instance: {
                    [Statement]: {
                        async execute() {
                            throw parsingErrors[0]
                        },
                    },
                    scope,
                    tokens: line.validTokens,
                    parsingErrors,
                    validate: () => parsingErrors,
                    async execute() {
                        throw parsingErrors[0]
                    },
                },
                consumed: lineConsumed,
            }
        },
    }
}
