import { IncompleteEvaluable, NotDefinedIdentifierError } from '../../../../mod'
import { TOKEN_TYPE } from '../../../tokenize/token'
import { StartingTokenParser } from '../rule'

export const identifierStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.IDENTIFIER,
    *parse(tokens) {
        const instance = new IncompleteEvaluable([], [tokens[0]])

        instance.parsingErrors = instance.parsingErrors.concat([
            new NotDefinedIdentifierError({
                resource: {
                    name: tokens[0].value,
                },
                tokens: [tokens[0]],
            }),
        ])

        yield [instance, tokens.slice(1)]
    },
}
