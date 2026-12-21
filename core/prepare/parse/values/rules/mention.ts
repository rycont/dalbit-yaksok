import {
    FileForRunNotExistError,
    IncompleteEvaluable,
    isMentionable,
    Mention,
    Mentionable,
    MentionRequiresRunFrame,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import type { Scope } from '@dalbit-yaksok/core'
import { parseBuildPattern } from '../parse'
import type { StartingTokenParser } from '../rule'

export function createMentionStarter(scope: Scope): StartingTokenParser {
    return {
        tokenType: TOKEN_TYPE.MENTION,
        *parse(tokens, parse) {
            const [mention, ...body] = tokens
            const { session } = scope
            const [key] = session.globalScope.findSlot(mention.value)
            const value =
                key === null ? undefined : session.globalFrame.get(key)
            if (!isMentionable(value)) {
                const name = mention.value.slice(1)
                const node = new IncompleteEvaluable([], tokens)
                node.parsingErrors.push(
                    Object.hasOwn(session.files, name)
                        ? new MentionRequiresRunFrame({
                              scope,
                              node,
                              tokens: [mention],
                          })
                        : new FileForRunNotExistError({
                              scope,
                              node,
                              resource: {
                                  fileName: name,
                                  files: Object.keys(session.files),
                              },
                          }),
                )
                yield [node, []]
                return
            }

            const { patterns, frame } = value[Mentionable]
            for (const builder of patterns) {
                for (const { args, rest } of parseBuildPattern(
                    0,
                    [
                        {
                            pattern: builder.pattern,
                            build() {
                                return null
                            },
                        },
                    ],
                    body,
                    (remaining) => parse(remaining),
                )) {
                    const consumed = body.slice(0, body.length - rest.length)
                    const instance = builder.build(new Map(args), consumed)
                    if (instance) {
                        yield [
                            new Mention(
                                mention.value.slice(1),
                                instance,
                                frame,
                                [mention, ...consumed],
                            ),
                            rest,
                        ]
                    }
                }
            }
        },
    }
}
