import { t, TOKEN_TYPE, TypeOf } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser } from '../rule'

const parseTypeOf = createParserMachine('of', {
    of: p.target('value'),
    value: p.match([p.token({ pattern: t.IDENTIFIER('값'), target: 'kind' })]),
    kind: p.match([
        p.token({ pattern: t.IDENTIFIER('종류'), target: 'close' }),
    ]),
    close: p.terminate,
})

export const typeOfComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['의']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const candidates = parseTypeOf(tokens, parse)

        for (const candidate of candidates) {
            yield [
                new TypeOf(node, node.tokens.concat(candidate.consumed)),
                candidate.rest,
            ]
        }
    },
}
