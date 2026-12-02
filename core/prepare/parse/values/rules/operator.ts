import {
    Token,
    TOKEN_TYPE,
    Operator,
    Evaluable,
    Formula,
} from '../../../../mod'

import { ComposingTokenParser, NestedValueParser } from '../rule'

export const operators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    *parse(node, tokens, parse) {
        for (const [terms, leftTokens] of getTerms(tokens, parse)) {
            yield [
                new Formula(
                    null,
                    terms.concat([node]).toReversed(),
                    terms.flatMap((t) => t.tokens),
                ),
                leftTokens,
            ]
        }
    },
}

function* getTerms(
    tokens: Token[],
    parse: NestedValueParser,
): Generator<[(Operator | Evaluable)[], Token[]]> {
    if (tokens.length === 0) {
        yield [[], []]
    }

    const firstToken = tokens[0]
    const operatorNode = new Operator(firstToken.value, [firstToken])

    for (const candidate of parse(tokens.slice(1))) {
        const [parsedNode, leftTokens] = candidate

        if (leftTokens[0]?.type === TOKEN_TYPE.OPERATOR) {
            for (const followingCandidate of getTerms(
                leftTokens.slice(1),
                parse,
            )) {
                const [followingNodes, unparsedTokens] = followingCandidate
                yield [
                    followingNodes.concat([parsedNode, operatorNode]),
                    unparsedTokens,
                ]
            }
        } else {
            yield [[parsedNode, operatorNode], leftTokens]
        }
    }
}
