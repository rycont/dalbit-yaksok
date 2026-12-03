import type { Evaluable, Token } from '@dalbit-yaksok/core'
import type { ChainShapeBase, Matcher } from '@dalbit-yaksok/pattern'
import { initialTransition, setup, transition } from 'xstate'
import type { NestedValueParser } from './rule'

type TokenEdge = {
    pattern?: Matcher<ChainShapeBase>
    target: string
    capture?: boolean
}

type Rule = TokenEdge | { parse: 'evaluable'; terminate: readonly TokenEdge[] }
type States = Record<string, readonly Rule[] | null>

type ReadEvent = {
    type: 'READ'
    token: Token
    rest: Token[]
    value?: Evaluable
}

type Capture = { value: Evaluable } | { token: Token }

const parser = setup({
    types: {} as {
        input: Token[]
        context: { rest: Token[]; captures: Capture[] }
        events: ReadEvent
    },
})

export const p = {
    target: (target: string): readonly Rule[] => [{ target }],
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
                                    readEdge(edge, true),
                                )
                              : [readEdge(rule, false)],
                      ),
                  },
              },
    ])

    const machine = parser.createMachine({
        context: ({ input }) => ({ rest: input, captures: [] }),
        initial,
        states: Object.fromEntries(stateEntries),
    })

    return (tokens: Token[], parse: NestedValueParser) =>
        runParserMachine(machine, tokens, parse)
}

function runParserMachine(
    machine: ReturnType<typeof parser.createMachine>,
    tokens: Token[],
    parse: NestedValueParser,
): { captures: Capture[]; consumed: Token[]; rest: Token[] } | undefined {
    let [state] = initialTransition(machine, tokens)

    while (state.status !== 'done') {
        const { rest } = state.context
        const token = rest[0]
        if (!token) {
            return
        }

        const readToken: ReadEvent = {
            type: 'READ',
            token,
            rest: rest.slice(1),
        }
        let [next] = transition(machine, state, readToken)
        if (next.context.rest === rest) {
            for (const [value, leftTokens] of parse(rest)) {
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
            return
        }
        state = next
    }

    const { captures, rest } = state.context
    return {
        captures,
        consumed: tokens.slice(0, tokens.length - rest.length),
        rest,
    }
}

function readEdge({ pattern, target, capture }: TokenEdge, needsValue: boolean) {
    return {
        target,
        guard: ({ event }: { event: ReadEvent }) =>
            (event.value !== undefined) === needsValue &&
            (!pattern || pattern.func(pattern.id, event.token) !== false),
        actions: parser.assign({
            rest: ({ event }) => event.rest,
            captures: ({ context, event }) => {
                const captures = event.value
                    ? [...context.captures, { value: event.value }]
                    : context.captures
                return capture ? [...captures, { token: event.token }] : captures
            },
        }),
    }
}
