import { ListLiteral, t, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { StartingTokenParser } from '../rule'

const parseList = createParserMachine('open', {
    open: p.target('value'),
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
            ],
        }),
    ]),
    close: p.terminate,
})

export const listStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    *parse(tokens, parse) {
        const candiates = parseList(tokens, parse)

        for (const candidate of candiates) {
            const values = (candidate.records.get('items') ?? []).flatMap(
                (entry) => (entry.type === 'value' ? [entry.value] : []),
            )
            const bracket = candidate.records.get('close')?.[0]
            if (bracket?.type !== 'token') {
                return
            }
            yield [new ListLiteral(values, candidate.consumed), candidate.rest]
        }
    },
}
