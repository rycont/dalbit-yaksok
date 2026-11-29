import { Token, TOKEN_TYPE } from '@dalbit-yaksok/core'
import { StarterValueParser } from '../rule'

export const stringParser: StarterValueParser = {
    tokenType: TOKEN_TYPE.SINGLE_QUOTE,
    *parse(token, scope, parse): Generator<[Evaluable, Token[]]> {
        console.log(token)
        return
    },
}
