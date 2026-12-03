import { Expression, ListLiteral, t, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseList = createParserMachine('open', {
    open: p.target('value'),
    value: p.match([
        { pattern: t.CLOSING_BRACKET(']'), target: 'close' },
        { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
        {
            parse: 'evaluable',
            terminate: [
                { pattern: t.COMMA(), target: 'value' },
                { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
                { pattern: t.CLOSING_BRACKET(']'), target: 'close' },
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

        const { captures, consumed, rest } = result
        const values = captures.flatMap((part) =>
            'value' in part ? [part.value] : [],
        )
        const bracket = consumed[consumed.length - 1]
        yield [
            new ListLiteral(
                values,
                new Expression(bracket.value, [bracket]),
                consumed,
            ),
            rest,
        ]
    },
}
