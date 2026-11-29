import {
    Evaluable,
    ListLiteral,
    Node,
    Scope,
    SlotKey,
    TupleLiteral,
    YaksokError,
} from '@dalbit-yaksok/core'
import {
    FunctionPartType,
    FunctionSignature,
    ParameterElement,
} from '../type.ts'
import { TooManyArgumentsError } from '../error/too-many-arguments.ts'
import { InvokingArguments } from '../node/arguments.ts'

export function createInvokingArgumentsFactory(
    scope: Scope,
    signature: FunctionSignature,
    parameterSlots: Map<ParameterElement, SlotKey>,
) {
    return function invokingArgumentsFactory(nodes: Node[]) {
        const nodesWithPart = signature.headerParts.flatMap((part, index) =>
            part.type === FunctionPartType.parameter
                ? [
                      {
                          part,
                          node: nodes[index],
                      },
                  ]
                : [],
        )

        const entries = nodesWithPart.flatMap(
            ({ part, node }): ([SlotKey, Evaluable] | YaksokError)[] => {
                const isDestructure =
                    part.params.length !== 1 &&
                    (node instanceof TupleLiteral ||
                        node instanceof ListLiteral)

                if (isDestructure) {
                    const hasArgumentOverflow =
                        part.params.length < node.subnode.length

                    const destructured = node.subnode
                        .slice(0, part.params.length)
                        .map<[SlotKey, Evaluable] | YaksokError>(
                            (tupleItem, index) => [
                                parameterSlots.get(part.params[index])!,
                                tupleItem,
                            ],
                        )

                    if (!hasArgumentOverflow) {
                        return destructured
                    }

                    const overflowError = new TooManyArgumentsError({
                        resource: {
                            expectedMax: part.params.length,
                            given: node.subnode.length,
                        },
                        tokens: node.tokens,
                    })

                    return destructured.concat([overflowError])
                } else {
                    const entry: [SlotKey, Evaluable] = [
                        parameterSlots.get(part.params[0])!,
                        node as Evaluable,
                    ]

                    return [entry]
                }
            },
        )

        const group = Object.groupBy(entries, (entry) =>
            entry instanceof YaksokError ? 'error' : 'value',
        ) as {
            error?: YaksokError[]
            value?: [SlotKey, Evaluable][]
        }

        return new InvokingArguments(
            scope,
            signature.parameterScheme,
            parameterSlots,
            new Map(group.value),
            nodes.flatMap((n) => n.tokens),
            group.error || [],
        )
    }
}
