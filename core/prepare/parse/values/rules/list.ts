import {
    BrokenBracketError,
    ListLiteral,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseList = createParserMachine('open', {
    open: p.target('value', {
        record: 'open',
    }),
    value: p.match([
        p.token({
            pattern: t.CLOSING_BRACKET(']'),
            target: 'close',
        }),
        p.token({ pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' }),
        p.value({
            record: 'items',
            terminate: [
                p.token({ pattern: t.COMMA(), target: 'value' }),
                p.token({ pattern: t.NEW_LINE_IN_SEQUENCE(), target: 'value' }),
                p.token({
                    pattern: t.CLOSING_BRACKET(']'),
                    target: 'close',
                }),
                p.fallback((record) => {
                    const openToken = record.find((r) => r.key === 'open')

                    return new BrokenBracketError({
                        resource: {
                            message: '목록에는 닫는 괄호가 필요해요.',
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

export const listStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    *parse(tokens, parse) {
        const candidates = parseList(tokens, parse)

        for (const candidate of candidates) {
            const values = (candidate.records.get('items') ?? []).flatMap(
                (entry) => (entry.type === 'value' ? [entry.value] : []),
            )

            const instance = new ListLiteral(values, candidate.consumed)
            instance.parsingErrors = instance.parsingErrors.concat(
                candidate.errors,
            )

            yield [instance, candidate.rest]
        }
    },
}
