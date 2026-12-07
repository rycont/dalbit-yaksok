import type { Evaluable, Token, YaksokError } from '@dalbit-yaksok/core'
import type { ChainShapeBase, Matcher } from '@dalbit-yaksok/pattern'
import { initialTransition, setup, transition } from 'xstate'
import type { NestedValueParser } from './rule'

type TokenEdge = {
    pattern?: Matcher<ChainShapeBase>
    target: string
    record?: true | string
}

type Rule =
    | TokenEdge
    | {
          parse: 'evaluable'
          record?: true | string
          terminate: readonly TokenEdge[]
          terminateFallback?: (input: {
              value?: Evaluable
              consumed: Token[]
              rest: Token[]
          }) => YaksokError[] | undefined
      }
type States = Record<string, readonly Rule[] | null>

type ReadEvent = {
    type: 'READ'
    token: Token
    rest: Token[]
    value?: Evaluable
}

type Entry =
    | { type: 'token'; token: Token }
    | { type: 'evaluable'; evaluable: Evaluable }

type Records = Record<string, Entry[]>

const parser = setup({
    types: {} as {
        input: Token[]
        context: { rest: Token[]; records: Records }
        events: ReadEvent
    },
})

export const p = {
    target: (
        target: string,
        options?: { record?: true | string },
    ): readonly Rule[] => [{ target, ...options }],
    match: (rules: readonly Rule[]) => rules,
    terminate: null,
}

export function createParserMachine(initial: string, states: States) {
    const stateEntries = Object.entries(states).map(([name, rules]) => [
        name,
        rules === null
            ? { type: 'final' as const }
            : {
                  on: {
                      READ: rules.flatMap((rule) =>
                          'parse' in rule
                              ? rule.terminate.map((edge) =>
                                    readEdge(name, edge, true, rule.record),
                                )
                              : [readEdge(name, rule, false)],
                      ),
                  },
              },
    ])

    const machine = parser.createMachine({
        context: ({ input }) => ({ rest: input, records: {} }),
        initial,
        states: Object.fromEntries(stateEntries),
    })

    return (tokens: Token[], parse: NestedValueParser) =>
        runParserMachine(machine, states, tokens, parse)
}

function runParserMachine(
    machine: ReturnType<typeof parser.createMachine>,
    states: States,
    tokens: Token[],
    parse: NestedValueParser,
):
    | {
          records: Records
          consumed: Token[]
          rest: Token[]
          errors: YaksokError[]
      }
    | undefined {
    let [state] = initialTransition(machine, tokens)

    while (state.status !== 'done') {
        const { rest } = state.context
        const token = rest[0]
        let next = state
        if (token) {
            const readToken: ReadEvent = {
                type: 'READ',
                token,
                rest: rest.slice(1),
            }
            const [candidate] = transition(machine, state, readToken)
            next = candidate
        }
        let fallbackValue: Evaluable | undefined
        let fallbackRest = rest
        if (next.context.rest === rest) {
            for (const [value, leftTokens] of parse(rest)) {
                if (leftTokens.length < fallbackRest.length) {
                    fallbackValue = value
                    fallbackRest = leftTokens
                }
                const delimiter = leftTokens[0]
                if (!delimiter) {
                    continue
                }
                const readValue: ReadEvent = {
                    type: 'READ',
                    token: delimiter,
                    rest: leftTokens.slice(1),
                    value,
                }
                const [candidate] = transition(machine, state, readValue)
                if (candidate.context.rest !== rest) {
                    next = candidate
                    break
                }
            }
        }
        if (next.context.rest === rest) {
            const rules =
                typeof state.value === 'string' ? states[state.value] : null
            for (const rule of rules ?? []) {
                if (!('parse' in rule) || !rule.terminateFallback) {
                    continue
                }
                const consumed = tokens.slice(
                    0,
                    tokens.length - fallbackRest.length,
                )
                const errors = rule.terminateFallback({
                    value: fallbackValue,
                    consumed,
                    rest: fallbackRest,
                })
                if (!errors) {
                    continue
                }
                const key = rule.record === true ? undefined : rule.record
                const records =
                    key !== undefined && fallbackValue
                        ? appendRecord(state.context.records, key, {
                              type: 'evaluable',
                              evaluable: fallbackValue,
                          })
                        : state.context.records
                return { records, consumed, rest: fallbackRest, errors }
            }
            return
        }
        state = next
    }

    const { records, rest } = state.context
    return {
        records,
        consumed: tokens.slice(0, tokens.length - rest.length),
        rest,
        errors: [],
    }
}

function readEdge(
    source: string,
    { pattern, target, record }: TokenEdge,
    needsValue: boolean,
    recordValue?: true | string,
) {
    const transitionKey = `${source}-${target}`
    const tokenKey = record === true ? transitionKey : record
    const valueKey = recordValue === true ? transitionKey : recordValue

    return {
        target,
        guard: ({ event }: { event: ReadEvent }) =>
            (event.value !== undefined) === needsValue &&
            (!pattern || pattern.func(pattern.id, event.token) !== false),
        actions: parser.assign({
            rest: ({ event }) => event.rest,
            records: ({ context, event }) => {
                let records = context.records
                if (valueKey !== undefined && event.value) {
                    records = appendRecord(records, valueKey, {
                        type: 'evaluable',
                        evaluable: event.value,
                    })
                }
                if (tokenKey !== undefined) {
                    records = appendRecord(records, tokenKey, {
                        type: 'token',
                        token: event.token,
                    })
                }
                return records
            },
        }),
    }
}

function appendRecord(records: Records, key: string, entry: Entry) {
    return {
        ...records,
        [key]: [...(Object.hasOwn(records, key) ? records[key] : []), entry],
    }
}
