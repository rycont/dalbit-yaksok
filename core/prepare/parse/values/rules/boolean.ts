import { BooleanLiteral, TOKEN_TYPE } from '@dalbit-yaksok/core'
import type { StartingTokenParser } from '../rule'

const trueValues = new Set(['참', '맞음'])

export const booleanStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    value: new Set([...trueValues, '거짓', '아님']),
    *parse(tokens) {
        const [token] = tokens
        yield [
            new BooleanLiteral(trueValues.has(token.value), [token]),
            tokens.slice(1),
        ]
    },
}
