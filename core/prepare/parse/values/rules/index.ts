import {
    BrokenBracketError,
    EmptyLiteral,
    Expression,
    IndexFetch,
    MissingEvaluable,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'
import type { ComposingTokenParser } from '../rule'

const parseIndex = createParserMachine('open', {
    open: p.target('index'),
    index: p.match([
        { pattern: t.CLOSING_BRACKET(']'), target: 'close', record: true },
        {
            parse: 'evaluable',
            record: 'index',
            terminate: [
                { pattern: t.CLOSING_BRACKET(']'), target: 'close', record: true },
            ],
            terminateFallback: ({ consumed, rest }) =>
                rest.length === 0
                    ? [
                          new BrokenBracketError({
                              tokens: consumed,
                              resource: { message: '인덱스에는 닫는 대괄호(`]`)가 필요해요.' },
                          }),
                      ]
                    : undefined,
        },
    ]),
    close: p.terminate,
})

export const indexComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const result = parseIndex(tokens, parse)
        if (!result) {
            return
        }

        const { records, consumed, rest, errors } = result
        const index = records.index?.[0]
        const bracket = records['index-close']?.[0]
        const close =
            bracket?.type === 'token'
                ? new Expression(bracket.token.value, [bracket.token])
                : null
        const fetch = new IndexFetch(
            node,
            index?.type === 'evaluable' ? index.evaluable : new EmptyLiteral(),
            node.tokens.concat(consumed),
            close,
        )
        if (!index) {
            fetch.parsingErrors.push(
                new MissingEvaluable(
                    '인덱스',
                    '대괄호 안에 값을 넣어 주세요.',
                    consumed,
                ),
            )
        }
        fetch.parsingErrors.push(...errors)
        yield [fetch, rest]
    },
}
