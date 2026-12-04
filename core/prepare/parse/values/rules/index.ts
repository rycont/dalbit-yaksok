import { Expression, IndexFetch, t, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser } from '../rule'

const parseIndex = createParserMachine('open', {
    open: p.target('index'),
    index: p.match([
        {
            parse: 'evaluable',
            record: 'index',
            terminate: [
                { pattern: t.CLOSING_BRACKET(']'), target: 'close', record: true },
            ],
        },
    ]),
    close: p.terminate,
})

export const indexComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const result = parseIndex(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest } = result
        const index = records.index?.[0]
        const close = records['index-close']?.[0]
        if (index?.type !== 'evaluable' || close?.type !== 'token') {
            return
        }

        yield [
            new IndexFetch(
                node,
                index.evaluable,
                node.tokens.concat(consumed),
                new Expression(close.token.value, [close.token]),
            ),
            rest,
        ]
    },
}
