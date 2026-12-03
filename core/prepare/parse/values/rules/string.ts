import {
    Expression,
    StringPartSequence,
    StringStaticPart,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const escapes: Record<string, string> = {
    n: '\n',
    t: '\t',
    r: '\r',
    '\\': '\\',
    '"': '"',
    "'": "'",
}

export const stringStarters: StartingTokenParser[] = [
    TOKEN_TYPE.DOUBLE_QUOTE,
    TOKEN_TYPE.SINGLE_QUOTE,
].map((tokenType): StartingTokenParser => {
    const parseString = createParserMachine('open', {
        open: p.target('text', { record: true }),
        text: p.match([
            { pattern: t.STATIC_STRING(), target: 'text', record: 'content' },
            { pattern: t.OPENING_BRACKET('{'), target: 'interpolation' },
            { pattern: t[tokenType](), target: 'close', record: true },
        ]),
        interpolation: p.match([
            {
                parse: 'evaluable',
                record: 'content',
                terminate: [
                    { pattern: t.CLOSING_BRACKET('}'), target: 'text' },
                ],
            },
        ]),
        close: p.terminate,
    })

    return {
        tokenType,
        *parse(tokens, parse) {
            const result = parseString(tokens, parse)
            if (!result) {
                return
            }
            const { records, consumed, rest } = result
            const open = records['open-text']?.[0]
            const close = records['text-close']?.[0]
            if (open?.type !== 'token' || close?.type !== 'token') {
                return
            }
            const parts = (records.content ?? []).map((part) => {
                if (part.type === 'evaluable') {
                    return part.evaluable
                }
                const token = part.token
                const text = token.value.replace(
                    /\\(.)/g,
                    (_, char) => escapes[char] ?? `\\${char}`,
                )
                return new StringStaticPart(text, [token])
            })
            yield [
                new StringPartSequence(
                    [
                        new Expression(open.token.value, [open.token]),
                        ...parts,
                        new Expression(close.token.value, [close.token]),
                    ],
                    consumed,
                ),
                rest,
            ]
        },
    }
})
