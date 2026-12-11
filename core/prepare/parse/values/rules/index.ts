import { IndexFetch, t, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'

import type { ComposingTokenParser } from '../rule'

const parseIndex = createParserMachine('open', {
    open: p.target('index'),
    index: p.match([
        p.value({
            record: 'index',
            terminate: [
                p.token({
                    pattern: t.CLOSING_BRACKET(']'),
                    target: 'close',
                }),
            ],
        }),
    ]),
    close: p.terminate,
})

export const indexComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const candidates = parseIndex(tokens, parse)
        for (const candidate of candidates) {
            const index = candidate.records.get('index')?.[0]
            const close = candidate.records.get('close')?.[0]

            if (index?.type !== 'value' || close?.type !== 'token') {
                return
            }

            yield [
                new IndexFetch(
                    node,
                    index.value,
                    node.tokens.concat(candidate.consumed),
                ),
                candidate.rest,
            ]
        }
    },
}
