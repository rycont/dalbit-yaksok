import {
    BrokenBracketError,
    ListLiteral,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseList = createParserMachine('open', {
    open: p.target('value'),
    value: p.match([
        { pattern: t.CLOSING_BRACKET(']'), target: 'close' },
        { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
        {
            parse: 'evaluable',
            record: 'items',
            terminate: [
                { pattern: t.COMMA(), target: 'value' },
                { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' },
                { pattern: t.CLOSING_BRACKET(']'), target: 'close' },
            ],
            terminateFallback: ({ consumed, rest }) =>
                rest.length === 0
                    ? [
                          new BrokenBracketError({
                              tokens: consumed,
                              resource: {
                                  message:
                                      '목록에는 닫는 대괄호(`]`)가 필요해요.',
                              },
                          }),
                      ]
                    : undefined,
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

        const { records, consumed, rest, errors } = result
        const values = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )
        const node = new ListLiteral(values, consumed)
        node.parsingErrors.push(...errors)
        yield [node, rest]
    },
}
