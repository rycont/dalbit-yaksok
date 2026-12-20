import {
    StringLiteral,
    t,
    Token,
    TOKEN_TYPE,
    UnexpectedCharError,
    YaksokError,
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
            p.token({
                pattern: t.STATIC_STRING(),
                target: 'text',
                record: 'content',
            }),
            p.token({
                pattern: t.OPENING_BRACKET('{'),
                target: 'interpolation',
            }),
            p.token({ pattern: t[tokenType](), target: 'close' }),
        ]),
        interpolation: p.match([
            p.value({
                record: 'content',
                terminate: [
                    p.token({
                        pattern: t.CLOSING_BRACKET('}'),
                        target: 'text',
                    }),
                ],
            }),
        ]),
        close: p.terminate,
    })

    return {
        tokenType,
        *parse(tokens, parse) {
            const candidates = parseString(tokens, parse)

            for (const candidate of candidates) {
                const open = candidate.records.get('open')?.[0]
                const close = candidate.records.get('close')?.[0]

                if (open?.type !== 'token' || close?.type !== 'token') {
                    return
                }

                let validationErrors: YaksokError[] = []

                const parts = (candidate.records.get('content') ?? []).map(
                    (part) => {
                        if (part.type === 'value') {
                            return part.value
                        }

                        const token = part.value

                        if (token.value.includes('\n')) {
                            validationErrors = validationErrors.concat(
                                new UnexpectedCharError({
                                    resource: {
                                        char: '줄바꿈',
                                        parts: '문자열',
                                    },
                                    tokens: [token],
                                }),
                            )
                        }

                        const text = token.value.replace(
                            /\\(.)/g,
                            (_, char) => escapes[char] ?? `\\${char}`,
                        )

                        const newToken: Token = {
                            position: token.position,
                            type: token.type,
                            value: text,
                        }

                        return newToken
                    },
                )

                const instance = new StringLiteral(parts, candidate.consumed)

                instance.parsingErrors =
                    instance.parsingErrors.concat(validationErrors)

                yield [instance, candidate.rest]
            }
        },
    }
})
