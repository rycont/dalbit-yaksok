import {
    Expression,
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
            onFailure() {
                console.log('뭔가 안됨')
            },
        }),
    ]),
    close: p.terminate,
})

export const callComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const result = parseParenthesis(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest } = result
        const args = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )

        yield [new CallValue(node, args, node.tokens.concat(consumed)), rest]
    },
}

export const parenthesisStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    *parse(tokens, parse) {
        const result = parseParenthesis(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest } = result
        const bracket = records.close?.[0]
        if (bracket?.type !== 'token') {
            return
        }

        const items = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )
        const close = new Expression(bracket.token.value, [bracket.token])
        const node =
            items.length === 1 && !records.commas
                ? new ValueWithParenthesis(items[0], close, consumed)
                : new TupleLiteral(items, close, consumed)
        yield [node, rest]
    },
}
