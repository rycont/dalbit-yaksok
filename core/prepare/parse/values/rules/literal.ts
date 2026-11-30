import {
    BooleanLiteral,
    EmptyLiteral,
    Evaluable,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { StartingTokenParser } from '../rule'

function createLiteralStarter(
    value: Set<string>,
    factory: (tokens: Token[]) => Evaluable,
): StartingTokenParser {
    return {
        tokenType: TOKEN_TYPE.IDENTIFIER,
        value,
        *parse(tokens) {
            yield [factory([tokens[0]]), tokens.slice(1)]
        },
    }
}

export const literalStarters: StartingTokenParser[] = [
    createLiteralStarter(
        new Set(['참', '맞음']),
        (tokens) => new BooleanLiteral(true, tokens),
    ),
    createLiteralStarter(
        new Set(['거짓', '아님']),
        (tokens) => new BooleanLiteral(false, tokens),
    ),
    createLiteralStarter(new Set(['비어있음']), (tokens) => new EmptyLiteral(tokens)),
]
