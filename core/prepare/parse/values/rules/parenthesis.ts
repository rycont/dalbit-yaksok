import {
    BrokenBracketError,
    Expression,
    t,
    TOKEN_TYPE,
    TupleLiteral,
    ValueWithParenthesis,
} from '@dalbit-yaksok/core'
import { CallValue } from '@dalbit-yaksok/statement-function'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser, StartingTokenParser } from '../rule'

const parseParenthesis = createParserMachine('open', {
    open: p.target('item'),
    item: p.match([
        {
            pattern: t.CLOSING_PARENTHESIS(),
            target: 'close',
            record: 'close',
        },
        {
            parse: 'evaluable',
            record: 'items',
            terminate: [
                { pattern: t.COMMA(), target: 'item', record: 'commas' },
                {
                    pattern: t.CLOSING_PARENTHESIS(),
                    target: 'close',
                    record: 'close',
                },
            ],
            terminateFallback: ({ consumed, rest }) =>
                rest.length === 0
                    ? [
                          new BrokenBracketError({
                              tokens: consumed,
                              resource: { message: '닫는 소괄호(`)`)가 필요해요.' },
                          }),
                      ]
                    : undefined,
        },
    ]),
    close: p.terminate,
})

export const callComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const result = parseParenthesis(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest, errors } = result
        const args = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )
        const call = new CallValue(node, args, node.tokens.concat(consumed))
        call.parsingErrors.push(...errors)
        yield [call, rest]
    },
}

export const parenthesisStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_PARENTHESIS,
    *parse(tokens, parse) {
        const result = parseParenthesis(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest, errors } = result
        const bracket = records.close?.[0]

        const items = (records.items ?? []).flatMap((entry) =>
            entry.type === 'evaluable' ? [entry.evaluable] : [],
        )
        const close =
            bracket?.type === 'token'
                ? new Expression(bracket.token.value, [bracket.token])
                : null
        const node =
            items.length === 1 && !records.commas
                ? new ValueWithParenthesis(items[0], close, consumed)
                : new TupleLiteral(items, close, consumed)
        node.parsingErrors.push(...errors)
        yield [node, rest]
    },
}
