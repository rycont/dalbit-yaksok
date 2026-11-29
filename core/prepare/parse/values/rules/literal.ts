import {
    BooleanLiteral,
    EmptyLiteral,
    Evaluable,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { StarterValueParser } from '../rule'

function createLiteralStarter(
    value: string | string[],
    factory: (tokens: Token[]) => Evaluable,
): StarterValueParser {
    return {
        tokenType: TOKEN_TYPE.IDENTIFIER,
        value,
        *parse(tokens) {
            yield [factory([tokens[0]]), tokens.slice(1)]
        },
    }
}

export const literalStarters: StarterValueParser[] = [
    createLiteralStarter(
        ['참', '맞음'],
        (tokens) => new BooleanLiteral(true, tokens),
    ),
    createLiteralStarter(
        ['거짓', '아님'],
        (tokens) => new BooleanLiteral(false, tokens),
    ),
    createLiteralStarter('비어있음', (tokens) => new EmptyLiteral(tokens)),
]
