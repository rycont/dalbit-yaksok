import {
    Buildable,
    Evaluable,
    Identifier,
    Scope,
    Slot,
    SlotKey,
    SlotPattern,
    Token,
    TOKEN_TYPE,
} from '@dalbit-yaksok/core'
import {
    ComposingTokenParser,
    NestedValueParser,
    StartingTokenParser,
    ValueParseCandidate,
    ValueParseResult,
} from './rule'
import { numberStarter } from './rules/number'
import { stringStarters } from './rules/string'
import { literalStarters } from './rules/literal'
import { parenthesisStarter } from './rules/parenthesis'
import { listStarter } from './rules/list'
import { dictStarter } from './rules/dict'
import { notStarter, operatorCompounds } from './rules/operator'
import { indexCompound } from './rules/index'
import { mentionStarter } from './rules/mention'
import { splitIdentifierToken } from './split-identifiers'

export * from './rule'

const starters: StartingTokenParser[] = [
    // 식별자를 위한 파서는 없다. 이름 있는 모든 슬롯이 패턴으로 발견된다.
    // 멘션(@모듈)은 뒤 코드를 모듈 스코프와 함께 맞춰야 하므로 아직 별도
    // 스타터를 유지한다.
    mentionStarter,
    numberStarter,
    ...stringStarters,
    ...literalStarters,
    parenthesisStarter,
    listStarter,
    dictStarter,
    notStarter,
]

const composers: ComposingTokenParser[] = [indexCompound, ...operatorCompounds]

function parserValueMatches(
    candidate: Set<string> | undefined,
    value: string,
): boolean {
    if (!candidate) return true
    return candidate.has(value)
}

interface SeekableSlot {
    slot: Slot
}

// 같은 문장 안에서 같은 토큰 흐름은 같은 후보 목록을 가진다. 슬롯 시도마다
// 반복되던 하위 파싱을 나눠 쓰기 위해 (토큰 흐름, 금지 슬롯 집합) 단위로
// 메모한다. 메모는 parseValue 한 번의 호출 안에서만 유효하다. 스코프가
// 바뀌면 슬롯 목록이 달라지므로 호출을 넘나들지 않는다.
type ParseMemo = Map<string, ValueParseCandidate[]>

const SLOT_IDS = new WeakMap<Slot, number>()
let nextSlotId = 1

function slotId(slot: Slot): number {
    let id = SLOT_IDS.get(slot)
    if (!id) {
        id = nextSlotId++
        SLOT_IDS.set(slot, id)
    }
    return id
}

function memoKey(tokens: Token[], bannedSlot: Set<Slot>): string {
    const stream = tokens
        .map(
            (t) =>
                `${t.type} ${t.value} ${t.position.line}:${t.position.column}`,
        )
        .join('')
    const banned = [...bannedSlot]
        .map(slotId)
        .sort((a, b) => a - b)
        .join(',')
    return stream + '' + banned
}

export function* parseValue(
    scope: Scope,
    tokens: Token[],
    useMemo = true,
): ValueParseResult {
    // 패턴이 있는 슬롯만 수집한다. 패턴이 긴(구체적인) 슬롯부터 맞춰 본다.
    const seekableSlots = scope
        .enumerateSlots()
        .filter(
            ([, slot]) => slot.pattern !== null && slot[Buildable] != null,
        )
        .map(([, slot]) => ({ slot }))
        .toArray()
        .toSorted((a, b) => b.slot.pattern!.length - a.slot.pattern!.length)

    yield* parseValueWithSlots(
        scope,
        tokens,
        seekableSlots,
        new Set(),
        useMemo ? new Map() : null,
    )
}

function* parseValueWithSlots(
    scope: Scope,
    tokens: Token[],
    slots: SeekableSlot[],
    bannedSlot: Set<Slot>,
    memo: ParseMemo | null,
): ValueParseResult {
    // 재귀의 모든 간선은 토큰 흐름을 줄이거나 금지 집합을 키우므로 같은
    // 키의 재진입은 없다. 형제 시도의 중복 하위 파싱만 캐시로 합친다.
    if (memo) {
        const key = memoKey(tokens, bannedSlot)
        const cached = memo.get(key)
        if (cached) {
            yield* cached
            return
        }
        const results = [
            ...parseValueWithSlotsInner(scope, tokens, slots, bannedSlot, memo),
        ]
        memo.set(key, results)
        yield* results
        return
    }

    yield* parseValueWithSlotsInner(scope, tokens, slots, bannedSlot, memo)
}

function* parseValueWithSlotsInner(
    scope: Scope,
    tokens: Token[],
    slots: SeekableSlot[],
    bannedSlot: Set<Slot>,
    memo: ParseMemo | null,
): ValueParseResult {
    // 인자·피연산자 파싱용 콜백. 재진입 금지는 파서에 들어올 때마다
    // 초기화한다.
    const parse = (parsingTokens: Token[]): ValueParseResult =>
        parseValueWithSlots(scope, parsingTokens, slots, new Set(), memo)

    // 값 자체(리터럴·멘션)와 그 결합을 먼저 제안한다. 수식 결합이 있는
    // 입력(1 + 2 두배)에서 수식 전체가 먼저 선택되고, 슬롯이 전부를
    // 삼켜버리는 후보도 막힌다.
    yield* parseEvaluable(scope, tokens, parse)

    // 정적 부분으로 시작하는 패턴이 이 토큰에서 실제로 맞았는지 추적한다.
    // 맞은 슬롯이 있을 때만 날것의 식별자 후보를 생략한다(모호한 후보를
    // 금지하지 않기 위함이다).
    let claimedAsReference = false

    for (const { slot } of slots) {
        if (bannedSlot.has(slot)) continue

        // 정적 부분이 토큰 흐름에 아예 없으면 맞을 수 없다. 식별자 토큰의
        // 접미사(쪼개기 후보)까지 확인하고, 없으면 인자 파싱을 시도하지
        // 않는다.
        const staticsPresent = slot.pattern!.every((unit) => {
            if (typeof unit === 'symbol') return true

            return tokens.some(
                (token) =>
                    token.type === TOKEN_TYPE.IDENTIFIER &&
                    [...unit].some(
                        (name) =>
                            token.value === name ||
                            token.value.endsWith(name),
                    ),
            )
        })

        if (!staticsPresent) continue

        const valueCandidates = parseTokensFromPattern(
            tokens,
            slot.pattern!,
            0,
            (parsingTokens, patternIndex) =>
                parseValueWithSlots(
                    scope,
                    parsingTokens,
                    slots,
                    // 슬롯을 그 슬롯의 첫 인자에서 다시 맞추려 할 때만 금지해
                    // 무한 재귀를 막는다. 중첩 인자에서는 새로 맞출 수 있다.
                    patternIndex === 0
                        ? new Set([...bannedSlot, slot])
                        : bannedSlot,
                    memo,
                ),
        )

        let matched = false

        for (const [valueMap, leftTokens] of valueCandidates) {
            matched = true

            const consumed = tokens.slice(0, tokens.length - leftTokens.length)
            const evaluable = slot[Buildable]!(valueMap)
            // 소비된 토큰은 맞춤 시점의 정보라 빌더 밖에서 채운다.
            evaluable.tokens = consumed

            yield* parseCompounds(scope, evaluable, leftTokens, parse)
            yield [evaluable, leftTokens]
        }

        if (matched && slot.pattern![0] instanceof Set) {
            claimedAsReference = true
        }
    }

    // 그대로는 어떤 슬롯과도 맞지 않는 식별자(`먹을_음식을`)는 조사 등
    // 접미 정적 부분을 떼어 맞춰본다. 머리가 선언된 슬롯일 때만 쪼개며,
    // 쪼갠 입력의 모든 후보가 이 위치의 후보가 된다.
    if (tokens[0]?.type === TOKEN_TYPE.IDENTIFIER) {
        for (const [head, suffix] of splitIdentifierToken(tokens[0], scope)) {
            yield* parseValueWithSlots(
                scope,
                [head, suffix, ...tokens.slice(1)],
                slots,
                bannedSlot,
                memo,
            )
        }
    }

    // 어떤 슬롯도 이 토큰에서 정적 부분으로 시작해 실제로 맞지 않았다면
    // 날것의 식별자 후보를 남긴다. 선언되지 않은 이름도 후보로 보존해
    // 모호성을 잃지 않는다.
    if (!claimedAsReference && tokens[0]?.type === TOKEN_TYPE.IDENTIFIER) {
        yield [
            new Identifier(scope, null, tokens[0].value, [tokens[0]]),
            tokens.slice(1),
        ]
    }
}

function* parseTokensFromPattern(
    tokens: Token[],
    pattern: SlotPattern,
    patternIndex: number,
    parse: (tokens: Token[], patternIndex: number) => ValueParseResult,
): Generator<[Map<SlotKey, Evaluable>, Token[]]> {
    if (patternIndex === pattern.length) {
        yield [new Map(), tokens]
        return
    }

    if (tokens.length === 0) {
        return
    }

    const firstToken = tokens[0]
    const firstUnit = pattern[patternIndex]

    if (typeof firstUnit === 'symbol') {
        {
            for (const candidate of parse(tokens, patternIndex)) {
                const [value, leftTokens] = candidate
                const nextCandidates = parseTokensFromPattern(
                    leftTokens,
                    pattern,
                    patternIndex + 1,
                    parse,
                )

                for (const [valueMap, nextLeftTokens] of nextCandidates) {
                    const nextValueMap = new Map(valueMap)
                    nextValueMap.set(firstUnit, value)

                    yield [nextValueMap, nextLeftTokens]
                }
            }
        }
    } else {
        if (
            firstToken.type === TOKEN_TYPE.IDENTIFIER &&
            firstUnit.has(firstToken.value)
        ) {
            yield* parseTokensFromPattern(
                tokens.slice(1),
                pattern,
                patternIndex + 1,
                parse,
            )
        }
    }
}

export function* parseEvaluable(
    scope: Scope,
    tokens: Token[],
    parse: NestedValueParser,
): ValueParseResult {
    if (tokens.length === 0) return

    const startingToken = tokens[0]

    for (const starter of starters) {
        if (starter.tokenType !== startingToken.type) continue
        if (!parserValueMatches(starter.value, startingToken.value)) continue

        for (const candidate of starter.parse(tokens, scope, parse)) {
            // 더 긴 결합 후보를 먼저 제안한다.
            yield* parseCompounds(scope, candidate[0], candidate[1], parse)
            yield candidate
        }
    }
}

export function* parseCompounds(
    scope: Scope,
    node: Evaluable,
    tokens: Token[],
    parse: NestedValueParser,
): ValueParseResult {
    if (tokens.length === 0) return

    const startingToken = tokens[0]

    for (const compound of composers) {
        if (compound.tokenType !== startingToken.type) continue
        if (!parserValueMatches(compound.value, startingToken.value)) continue

        for (const candidate of compound.parse(node, tokens, scope, parse)) {
            yield* parseCompounds(scope, candidate[0], candidate[1], parse)
            yield candidate
        }
    }
}
