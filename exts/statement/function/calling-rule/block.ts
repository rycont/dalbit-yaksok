import {
    TOKEN_TYPE,
    RDRule,
    Token,
    t,
    UnexpectedTokenError,
    YaksokError,
    Evaluator,
    TokenLine,
    FactoryParsers,
    SlotKey,
    Evaluable,
    EmptyLiteral,
    SlotPattern,
    UnexpectedArgumentError,
} from '@dalbit-yaksok/core'
import { ParameterElement } from '../type.ts'
import {
    createParserMachine,
    p,
} from '../../../../core/prepare/parse/values/machine'

import { MissingRequiredArgumentError } from '../error/missing-required.ts'
import { FunctionInvoke } from '../node/invoke.ts'
import { createBlockCallRule } from './block-call.ts'

export function createBlockParameterRule(
    name: string,
    headPattern: SlotPattern,
    parameterSlots: Map<ParameterElement, SlotKey>,
    slotKey: SlotKey,
): RDRule {
    return createBlockCallRule(
        name,
        headPattern,
        (_args, line, body, parse, scope) => {
            const { parameters, parsingErrors } = parseBlockParameterTokens(
                body,
                parse,
                parameterSlots,
            )

            const tokens = line.validTokens.concat(
                body.flatMap((row) => row.validTokens),
            )

            const nodeInstance = new FunctionInvoke(
                scope,
                slotKey,
                parameters,
                tokens,
            )
            const missing: string[] = []
            for (const [parameter, key] of parameterSlots) {
                if (!parameters.has(key)) {
                    if (parameter.optional) {
                        parameters.set(key, new EmptyLiteral())
                    } else {
                        missing.push(parameter.name)
                    }
                }
            }
            if (missing.length > 0) {
                nodeInstance.parsingErrors.push(
                    new MissingRequiredArgumentError({
                        tokens: line.validTokens,
                        resource: { names: missing },
                        scope,
                    }),
                )
            }
            for (const error of parsingErrors) {
                error.scope = scope
                nodeInstance.parsingErrors.push(error)
            }

            return new Evaluator(scope, nodeInstance, tokens)
        },
    )
}

const parseParameterBlock = createParserMachine('name', {
    name: p.match([
        p.token({
            pattern: t.IDENTIFIER(),
            target: 'colon',
            record: 'entries',
        }),
    ]),
    colon: p.match([p.token({ pattern: t.COLON(), target: 'value' })]),
    value: p.value({
        record: 'entries',
        terminate: [
            p.token({ pattern: t.NEW_LINE_IN_SEQUENCE('\n'), target: 'name' }),
            p.token({ pattern: t.NEW_LINE_IN_SEQUENCE(''), target: 'close' }),
        ],
    }),
    close: p.terminate,
})

function parseBlockParameterTokens(
    tokenLines: TokenLine[],
    parse: FactoryParsers,
    parameterSlots: Map<ParameterElement, SlotKey>,
): {
    parsingErrors: YaksokError[]
    parameters: Map<SlotKey, Evaluable>
} {
    const boundaries = new Set<Token>()
    const tokens = tokenLines.flatMap(({ validTokens }, index) => {
        const last = validTokens[validTokens.length - 1]
        const boundary: Token = {
            type: TOKEN_TYPE.NEW_LINE_IN_SEQUENCE,
            // The last line ends the block rather than starting another entry.
            value: index === tokenLines.length - 1 ? '' : '\n',
            position: {
                ...last.position,
                column: last.position.column + last.value.length,
            },
        }
        boundaries.add(boundary)
        return [...validTokens, boundary]
    })

    const candidates = parseParameterBlock(tokens, function* (remaining) {
        const end = remaining.findIndex((token) => boundaries.has(token))
        if (end !== -1) {
            yield [parse.value(remaining.slice(0, end)), remaining.slice(end)]
        }
    })

    const parameters = new Map<SlotKey, Evaluable>()

    for (const candidate of candidates) {
        const nameToSlotKey = new Map(
            parameterSlots
                .entries()
                .map(([parameter, key]) => [parameter.name, key]),
        )

        let unknown: readonly Token[] = []
        const entries = candidate.records.get('entries') ?? []

        for (let index = 0; index < entries.length; index += 2) {
            const name = entries[index]
            const value = entries[index + 1]
            if (name.type !== 'token' || value?.type !== 'value') {
                continue
            }
            const key = nameToSlotKey.get(name.value.value)
            if (key === undefined) {
                unknown = unknown.concat(name.value)
            } else {
                parameters.set(key, value.value)
            }
        }

        return {
            parameters,
            parsingErrors: unknown.length
                ? [
                      new UnexpectedArgumentError({
                          tokens: [unknown[0]],
                          resource: {
                              names: unknown.map((token) => token.value),
                          },
                      }),
                  ]
                : [],
        }
    }

    // if (!result) {
    return {
        parameters,
        parsingErrors: [
            new UnexpectedTokenError({
                resource: { parts: '약속 부르기' },
                tokens: tokenLines.flatMap((line) => line.validTokens),
            }),
        ],
    }
    // }
}
