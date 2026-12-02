import { TOKEN_TYPE, Operator, Formula } from '../../../../mod'

import { ComposingTokenParser } from '../rule'

export const operators: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPERATOR,
    sequential: true,
    *parse(node, tokens, parse) {
        const operator = new Operator(tokens[0].value, [tokens[0]])
        const leftTerms = node instanceof Formula ? node.subnode : [node]

        for (const [right, leftTokens] of parse(tokens.slice(1))) {
            yield [
                new Formula(
                    node.scope,
                    [...leftTerms, operator, right],
                    node.tokens.concat(
                        tokens.slice(0, tokens.length - leftTokens.length),
                    ),
                ),
                leftTokens,
            ]
        }
    },
}
