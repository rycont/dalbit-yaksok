import { EmptyLiteral, TOKEN_TYPE } from '@dalbit-yaksok/core'
import type { StartingTokenParser } from '../rule'

export const emptyStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set(['비어있음']),
    *parse(tokens) {
        yield [new EmptyLiteral([tokens[0]]), tokens.slice(1)]
    },
}
