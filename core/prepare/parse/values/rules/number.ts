import { NumberLiteral, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { StarterValueParser } from '../rule'

export const numberStarter: StarterValueParser = {
    tokenType: TOKEN_TYPE.NUMBER,
    *parse(tokens) {
        yield [
            new NumberLiteral(parseFloat(tokens[0].value), [tokens[0]]),
            tokens.slice(1),
        ]
    },
}
