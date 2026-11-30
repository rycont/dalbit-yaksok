import { NumberLiteral, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { StartingTokenParser } from '../rule'

export const numberStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.NUMBER,
    *parse(tokens) {
        yield [
            new NumberLiteral(parseFloat(tokens[0].value), [tokens[0]]),
            tokens.slice(1),
        ]
    },
}
