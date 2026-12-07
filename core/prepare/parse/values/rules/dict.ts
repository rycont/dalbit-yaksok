import {
    BrokenBracketError,
    DictLiteral,
    type DictEntry,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseDict = createParserMachine('open', {
    open: p.target('key'),
    key: p.match([
        { pattern: t.CLOSING_BRACE(), target: 'close' },
        { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'key' },
        { pattern: t.IDENTIFIER(), target: 'colon', record: 'entries' },
        { pattern: t.NUMBER(), target: 'colon', record: 'entries' },
    ]),
    colon: p.match([{ pattern: t.COLON(), target: 'value' }]),
    value: p.match([
        {
            parse: 'evaluable',
            record: 'entries',
            terminate: [
                { pattern: t.COMMA(), target: 'key' },
                { pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'key' },
                { pattern: t.CLOSING_BRACE(), target: 'close' },
            ],
            terminateFallback: ({ value, consumed, rest }) =>
                value && rest.length === 0
                    ? [
                          new BrokenBracketError({
                              tokens: consumed,
                              resource: {
                                  message:
                                      '사전에는 닫는 중괄호(`}`)가 필요해요.',
                              },
                          }),
                      ]
                    : undefined,
        },
    ]),
    close: p.terminate,
})

export const dictStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACE,
    *parse(tokens, parse) {
        const result = parseDict(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest, errors } = result
        const entries = records.entries ?? []
        const pairs: DictEntry[] = []
        for (let i = 0; i < entries.length; i += 2) {
            const key = entries[i]
            const value = entries[i + 1]
            if (key.type !== 'token' || value?.type !== 'evaluable') {
                return
            }

            const token = key.token
            const name =
                token.type === TOKEN_TYPE.NUMBER
                    ? Number(token.value)
                    : token.value
            pairs.push({ key: name, value: value.evaluable })
        }

        const node = new DictLiteral(pairs, consumed)
        node.parsingErrors.push(...errors)
        yield [node, rest]
    },
}
