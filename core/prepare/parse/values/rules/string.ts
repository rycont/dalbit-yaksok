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
        open: p.target('text'),
        text: p.match([
            { pattern: t.STATIC_STRING(), target: 'text', capture: true },
            { pattern: t.OPENING_BRACKET('{'), target: 'interpolation' },
            { pattern: t[tokenType](), target: 'close' },
        ]),
        interpolation: p.match([
            {
                parse: 'evaluable',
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
            const { captures, consumed, rest } = result
            const open = consumed[0]
            const close = consumed[consumed.length - 1]
            const parts = captures.map((part) => {
                if ('value' in part) {
                    return part.value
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
                        new Expression(open.value, [open]),
                        ...parts,
                        new Expression(close.value, [close]),
                    ],
                    consumed,
                ),
                rest,
            ]
        },
    }
})
