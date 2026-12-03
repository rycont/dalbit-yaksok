import {
    Expression,
    t,
    TOKEN_TYPE,
    TupleLiteral,
    ValueWithParenthesis,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseParenthesis = createParserMachine('open', {
    open: p.target('item'),
    item: p.match([
        {
            pattern: t.CLOSING_PARENTHESIS(),
            target: 'close',
            record: 'close',
        },
        {
            parse: 'evaluable',
            record: 'items',
            terminate: [
                { pattern: t.COMMA(), target: 'item', record: 'commas' },
                {
                    pattern: t.CLOSING_PARENTHESIS(),
                    target: 'close',
                    record: 'close',
                },
            ],
        },
    ]),
    close: p.terminate,
})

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
