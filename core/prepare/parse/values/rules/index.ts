import {
    blue,
    BrokenBracketError,
    IncompleteEvaluable,
    IndexFetch,
    MissingEvaluable,
    t,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import { createParserMachine, p } from '../machine'

import type { ComposingTokenParser } from '../rule'

const parseIndex = createParserMachine('open', {
    open: p.target('index', {
        record: 'open',
    }),
    index: p.match([
        p.value({
            record: 'index',
            terminate: [
                p.token({
                    pattern: t.CLOSING_BRACKET(']'),
                    target: 'close',
                }),
                p.fallback((record) => {
                    const openToken = record.find((r) => r.key === 'open')

                    return new BrokenBracketError({
                        resource: {
                            message: `인덱스 읽기에는 닫는 괄호가 필요해요. 인덱스 다음을 ${blue(']')}로 닫아주세요.`,
                        },
                        tokens:
                            openToken?.type === 'token'
                                ? [openToken.value]
                                : [],
                    })
                }),
            ],
        }),
        p.fallback((record) => {
            const openToken = record.find((r) => r.key === 'open')

            return new MissingEvaluable(
                '값을 읽어올 인덱스가',
                '대괄호 사이에 인덱스를 적어주세요.',
                openToken?.type === 'token' ? [openToken.value] : [],
            )
        }),
    ]),
    close: p.terminate,
})

export const indexComposer: ComposingTokenParser = {
    tokenType: TOKEN_TYPE.OPENING_BRACKET,
    value: new Set(['[']),
    requiresAtomicTarget: true,
    *parse(node, tokens, parse) {
        const candidates = parseIndex(tokens, parse)
        for (const candidate of candidates) {
            const index = candidate.records.get('index')?.[0]

            if (index?.type !== 'value') {
                const instance = new IncompleteEvaluable(
                    [node],
                    candidate.consumed,
                )

                instance.parsingErrors = instance.parsingErrors.concat(
                    candidate.errors,
                )

                yield [instance, candidate.rest]

                return
            }

            const instance = new IndexFetch(
                node,
                index.value,
                node.tokens.concat(candidate.consumed),
            )

            instance.parsingErrors = instance.parsingErrors.concat(
                candidate.errors,
            )

            yield [instance, candidate.rest]
        }
    },
}
