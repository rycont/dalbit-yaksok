import {
    createLineFetcher,
    executeMention,
    isMentionable,
    Mentionable,
    Statement,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import type { RDRule, RunFrame } from '@dalbit-yaksok/core'

export const mentionBlockRule: RDRule = {
    name: '멘션 블록 호출',
    factory(code, parse, scope) {
        const [head, afterHead] = code.consume()
        const [mention, ...memberTokens] = head.validTokens
        if (
            mention?.type !== TOKEN_TYPE.MENTION ||
            memberTokens.length === 0 ||
            afterHead.block.look.length === 0
        ) {
            return null
        }

        const { globalScope, globalFrame } = scope.session
        const [key] = globalScope.findSlot(mention.value)
        const target = key === null ? undefined : globalFrame.get(key)
        if (!isMentionable(target)) {
            return null
        }

        const { blockRules, frame } = target[Mentionable]
        if (!blockRules?.length) {
            return null
        }

        const lines = code.lines.slice()
        lines[code.currentIndex] = { ...head, validTokens: memberTokens }
        const moduleCode = createLineFetcher<true>(lines, code.currentIndex)
        for (const rule of blockRules) {
            const result = rule.factory(moduleCode, parse, scope)
            if (!result) {
                continue
            }

            const { instance } = result
            const tokens = [mention, ...instance.tokens]
            const execute = (runFrame: RunFrame) =>
                executeMention(
                    instance,
                    runFrame,
                    frame,
                    mention.value.slice(1),
                    tokens,
                )
            return {
                ...result,
                consumed: createLineFetcher(
                    code.lines,
                    result.consumed.currentIndex,
                ),
                instance: {
                    [Statement]: { execute },
                    scope: instance.scope,
                    tokens,
                    parsingErrors: instance.parsingErrors,
                    validate: () => instance.validate(),
                    execute,
                },
            }
        }
        return null
    },
}
