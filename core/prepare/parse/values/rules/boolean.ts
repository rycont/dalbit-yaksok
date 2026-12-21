import { BooleanLiteral } from '@dalbit-yaksok/core'
import type { BuilderPattern } from '@dalbit-yaksok/core'

export const booleanPatterns: readonly BuilderPattern[] = [
    {
        pattern: [new Set(['참', '맞음'])],
        build: (_args, tokens) => new BooleanLiteral(true, tokens),
    },
    {
        pattern: [new Set(['거짓', '아님'])],
        build: (_args, tokens) => new BooleanLiteral(false, tokens),
    },
]
