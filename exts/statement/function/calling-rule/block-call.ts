import {
    UserDefinedRDRule,
    parseBuildPattern,
    parseValue,
} from '@dalbit-yaksok/core'
import type {
    Evaluable,
    FactoryParsers,
    RDRule,
    Scope,
    SlotKey,
    SlotPattern,
    Statement,
    TokenLine,
} from '@dalbit-yaksok/core'

export function createBlockCallRule(
    name: string,
    pattern: SlotPattern,
    build: (
        args: Map<SlotKey, Evaluable>,
        head: TokenLine,
        body: TokenLine[],
        parse: FactoryParsers,
        scope: Scope,
    ) => Statement,
): RDRule & { [UserDefinedRDRule]: true } {
    return {
        [UserDefinedRDRule]: true,
        name,
        factory(code, parse, scope) {
            const [head, afterHead] = code.consume()
            const block = afterHead.block
            if (block.look.length === 0) {
                return null
            }

            const builders = scope
                .enumerateParent()
                .flatMap((current) => current.builderPatterns)
                .toArray()

            for (const { args, rest } of parseBuildPattern(
                0,
                [
                    {
                        build() {
                            return null
                        },
                        pattern,
                    },
                ],
                head.validTokens,
                (tokens) => parseValue(builders, tokens),
            )) {
                if (rest.length === 0) {
                    const [body, consumed] = block.consume()
                    return {
                        instance: build(
                            new Map(args),
                            head,
                            body,
                            parse,
                            scope,
                        ),
                        consumed,
                    }
                }
            }
            return null
        },
    }
}
