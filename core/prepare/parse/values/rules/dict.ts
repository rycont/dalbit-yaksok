import {
    blue,
    BrokenBracketError,
    DictLiteral,
    EvaluableObject,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseDict = createParserMachine('open', {
    open: p.target('key', {
        record: 'open',
    }),
    key: p.match([
        p.token({
            pattern: t.CLOSING_BRACE(),
            target: 'close',
            record: 'brace',
        }),
        p.token({ pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'key' }),
        p.token({
            pattern: t.IDENTIFIER(),
            target: 'colon',
            record: 'entries',
        }),
        p.token({ pattern: t.NUMBER(), target: 'colon', record: 'entries' }),
    ]),
    colon: p.match([p.token({ pattern: t.COLON(), target: 'value' })]),
    value: p.match([
        p.value({
            record: 'entries',
            terminate: [
                p.token({ pattern: t.COMMA(), target: 'key' }),
                p.token({ pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'key' }),
                p.token({
                    pattern: t.CLOSING_BRACE(),
                    target: 'close',
                    record: 'brace',
                }),
                p.fallback((record) => {
                    const openToken = record.find((r) => r.key === 'open')

                    return new BrokenBracketError({
                        resource: {
                            message: `사전에는 닫는 괄호가 필요해요. ${blue('}')}로 사전을 닫아주세요.`,
                        },
                        tokens:
                            openToken?.type === 'token'
                                ? [openToken.value]
                                : [],
                    })
                }),
            ],
        }),
    ]),
    close: p.terminate,
})

export const dictStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACE,
    *parse(tokens, parse) {
        const candidates = parseDict(tokens, parse)

        for (const candidate of candidates) {
            const entries = candidate.records.get('entries') ?? []
            const pairs = new Map<string | number, EvaluableObject>()

            for (let i = 0; i < entries.length; i += 2) {
                const key = entries[i]
                const value = entries[i + 1]
                if (key.type !== 'token' || value?.type !== 'value') {
                    return
                }

                const token = key.value
                const name =
                    token.type === TOKEN_TYPE.NUMBER
                        ? Number(token.value)
                        : token.value

                pairs.set(name, value.value)
            }

            const instance = new DictLiteral(pairs, candidate.consumed)

            instance.parsingErrors = instance.parsingErrors.concat(
                candidate.errors,
            )

            yield [instance, candidate.rest]
        }
    },
}
