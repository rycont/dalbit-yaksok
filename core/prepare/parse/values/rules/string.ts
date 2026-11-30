import {
    Evaluable,
    Expression,
    StringPartSequence,
    StringStaticPart,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { StartingTokenParser, ValueParseResult } from '../rule'

const escapeMap: Record<string, string> = {
    n: '\n',
    t: '\t',
    r: '\r',
    '\\': '\\',
    '"': '"',
    "'": "'",
}

function unescapeString(str: string): string {
    return str.replace(/\\(.)/g, (_, char) => escapeMap[char] ?? `\\${char}`)
}

type StringPart = StringStaticPart | Evaluable | Expression

function createStringStarter(
    quoteType: TOKEN_TYPE,
    quote: string,
): StartingTokenParser {
    return {
        tokenType: quoteType,
        *parse(tokens, scope, parse) {
            yield* collect(
                [new Expression(quote, [tokens[0]])],
                tokens.slice(1),
            )

            function* collect(
                parts: StringPart[],
                rest: Token[],
            ): ValueParseResult {
                const token = rest[0]

                if (!token) {
                    return
                }

                if (token.type === quoteType) {
                    const content = parts.concat(new Expression(quote, [token]))
                    const consumed = tokens.slice(
                        0,
                        tokens.length - rest.length + 1,
                    )

                    yield [
                        new StringPartSequence(scope, content, consumed),
                        rest.slice(1),
                    ]
                    return
                }

                if (token.type === TOKEN_TYPE.STATIC_STRING) {
                    yield* collect(
                        parts.concat(
                            new StringStaticPart(
                                scope,
                                unescapeString(token.value),
                                [token],
                            ),
                        ),
                        rest.slice(1),
                    )
                    return
                }

                if (token.type === TOKEN_TYPE.OPENING_BRACKET) {
                    for (const [interpolation, interpolationRest] of parse(
                        rest.slice(1),
                    )) {
                        if (
                            interpolationRest[0]?.type !==
                            TOKEN_TYPE.CLOSING_BRACKET
                        ) {
                            continue
                        }

                        yield* collect(
                            parts.concat(interpolation),
                            interpolationRest.slice(1),
                        )
                    }
                }
            }
        },
    }
}

export const stringStarters: StartingTokenParser[] = [
    createStringStarter(TOKEN_TYPE.DOUBLE_QUOTE, '"'),
    createStringStarter(TOKEN_TYPE.SINGLE_QUOTE, "'"),
]
