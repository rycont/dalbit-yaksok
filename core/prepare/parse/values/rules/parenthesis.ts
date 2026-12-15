import {
    t,
    TOKEN_TYPE,
    TupleLiteral,
    ValueWithParenthesis,
} from '@dalbit-yaksok/core'
import { CallValue } from '@dalbit-yaksok/statement-function'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser, StartingTokenParser } from '../rule'

const parseParenthesis = createParserMachine('open', {
    open: p.target('item'),
    item: p.match([
        p.token({
            pattern: t.CLOSING_PARENTHESIS(),
            target: 'close',
            record: 'close',
        }),
        p.value({
            record: 'items',
            terminate: [
                p.token({
                    pattern: t.COMMA(),
                    target: 'item',
                    record: 'commas',
                }),
                p.token({
                    pattern: t.CLOSING_PARENTHESIS(),
                    target: 'close',
                    record: 'close',
                }),
            ],
        }),
    ]),
    close: p.terminate,
})

export const callComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const candidates = parseParenthesis(tokens, parse)

        for (const candidate of candidates) {
            const args = (candidate.records.get('items') ?? []).flatMap(
                (entry) => (entry.type === 'value' ? [entry.value] : []),
            )

            yield [
                new CallValue(
                    node,
                    args,
                    node.tokens.concat(candidate.consumed),
                ),
                candidate.rest,
            ]
        }
    },
}

export const parenthesisStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    *parse(tokens, parse) {
        const candidates = parseParenthesis(tokens, parse)

        for (const candidate of candidates) {
            const bracket = candidate.records.get('close')?.[0]
            if (bracket?.type !== 'token') {
                return
            }

            const items = (candidate.records.get('items') ?? []).flatMap(
                (entry) => (entry.type === 'value' ? [entry.value] : []),
            )

            const node =
                items.length === 1 && !candidate.records.get('commas')
                    ? new ValueWithParenthesis(items[0], candidate.consumed)
                    : new TupleLiteral(items, candidate.consumed)
            yield [node, candidate.rest]
        }
    },
}
