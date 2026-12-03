import { Expression, ListLiteral, t, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseList = createParserMachine('open', {
    open: p.target('value'),
    value: p.match([
        { pattern: t.CLOSING_BRACKET(']'), target: 'close', record: true },
        { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
        {
            parse: 'evaluable',
            record: 'items',
            terminate: [
                { pattern: t.COMMA(), target: 'value' },
                { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
                { pattern: t.CLOSING_BRACKET(']'), target: 'close', record: true },
            ],
        },
    ]),
    close: p.terminate,
})

export const listStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    *parse(tokens, parse) {
        const result = parseList(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest } = result
        const values = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )
        const bracket = records['value-close']?.[0]
        if (bracket?.type !== 'token') {
            return
        }
        yield [
            new ListLiteral(
                values,
                new Expression(bracket.token.value, [bracket.token]),
                consumed,
            ),
            rest,
        ]
    },
}
