import { t, TOKEN_TYPE, TypeCast } from '@dalbit-yaksok/core'
import type { TypeCastTarget } from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser } from '../rule'

const targets = new Map<string, TypeCastTarget>([
    ['숫자로', '숫자'],
    ['문자열로', '문자열'],
    ['문자로', '문자열'],
    ['참거짓으로', '참거짓'],
    ['불리언으로', '참거짓'],
])

const parseTypeCast = createParserMachine('particle', {
    particle: p.target('type'),
    type: p.match([
        {
            pattern: t.IDENTIFIER(...targets.keys()),
            target: 'verb',
            record: 'type',
        },
    ]),
    verb: p.match([{ pattern: t.IDENTIFIER('바꾸기'), target: 'close' }]),
    close: p.terminate,
})

export const typeCastComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['을', '를']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const result = parseTypeCast(tokens, parse)
        const type = result?.records.type?.[0]
        if (!result || type?.type !== 'token') {
            return
        }

        const target = targets.get(type.token.value)
        if (target !== undefined) {
            yield [
                new TypeCast(node, target, node.tokens.concat(result.consumed)),
                result.rest,
            ]
        }
    },
}
