import { Evaluable, Scope, Token } from '@dalbit-yaksok/core'
import {
    CompoundValueParser,
    StarterValueParser,
    ValueParseResult,
    parserMatchesToken,
} from './rule'
import { numberStarter } from './rules/number'
import { stringStarters } from './rules/string'
import { literalStarters } from './rules/literal'
import { identifierStarter } from './rules/identifier'
import { parenthesisStarter } from './rules/parenthesis'
import { listStarter } from './rules/list'
import { dictStarter } from './rules/dict'
import { notStarter, operatorCompounds } from './rules/operator'
import { indexCompound } from './rules/index'
import { mentionStarter } from './rules/mention'

export * from './rule'

const coreStarters: StarterValueParser[] = [
    mentionStarter,
    numberStarter,
    ...stringStarters,
    ...literalStarters,
    identifierStarter,
    parenthesisStarter,
    listStarter,
    dictStarter,
    notStarter,
]

const coreCompounds: CompoundValueParser[] = [
    indexCompound,
    ...operatorCompounds,
]

export function* parseValue(tokens: Token[], scope: Scope): ValueParseResult {
    if (tokens.length === 0) {
        return
    }

    const { starters, compounds } = collectValueParsers(scope)

    const first = tokens[0]

    for (const starter of starters.filter((s) =>
        parserMatchesToken(s, first),
    )) {
        yield* extend(
            starter.parse(tokens, scope, (t) => parseValue(t, scope)),
            scope,
            compounds,
        )
    }
}

// 스코프의 규칙 목록에서 확장이 등록한 값 파서를 모은다. 확장 starter는
// core starter보다 앞에 둬서, 호출 패턴 후보가 맨 식별자 후보보다 먼저
// 제안되게 한다.
function collectValueParsers(scope: Scope): {
    starters: StarterValueParser[]
    compounds: CompoundValueParser[]
} {
    const extensionStarters: StarterValueParser[] = []
    const extensionCompounds: CompoundValueParser[] = []

    for (const ruleList of scope.getRuleListStack()) {
        for (const capability of ruleList.value) {
            extensionStarters.push(...(capability.starters ?? []))
            extensionCompounds.push(...(capability.compounds ?? []))
        }
    }

    return {
        starters: extensionStarters.concat(coreStarters),
        compounds: coreCompounds.concat(extensionCompounds),
    }
}

// 더 길게 이어 읽은 후보를 먼저 내보내고, 그다음 현재 후보를 내보낸다.
// 바깥 파서가 먼저 제안된 후보부터 시도하다가 맞지 않으면 짧은 후보로
// 돌아올 수 있게 하기 위해서다.
function* extend(
    candidates: ValueParseResult,
    scope: Scope,
    compounds: CompoundValueParser[],
): ValueParseResult {
    for (const [parsedNode, leftTokens] of candidates) {
        yield* parseLeftTokens(parsedNode, leftTokens, scope, compounds)
        yield [parsedNode, leftTokens]
    }
}

function* parseLeftTokens(
    parsedNode: Evaluable,
    tokens: Token[],
    scope: Scope,
    compounds: CompoundValueParser[],
): ValueParseResult {
    if (tokens.length === 0) {
        return
    }

    const first = tokens[0]

    for (const compound of compounds.filter((c) =>
        parserMatchesToken(c, first),
    )) {
        yield* extend(
            compound.parse(parsedNode, tokens, scope, (t) =>
                parseValue(t, scope),
            ),
            scope,
            compounds,
        )
    }
}
