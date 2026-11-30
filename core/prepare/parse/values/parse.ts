import {
    FileForRunNotExistError,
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
import { PARSE_STATS } from './parse-stats.ts'
import { UnknownMentionTarget } from './rules/mention'
import { splitIdentifierToken } from './split-identifiers'

export * from './rule'

const starters: StartingTokenParser[] = [
    // 식별자와 멘션을 위한 별도 파서는 없다. 이름 있는 모든 슬롯이 패턴으로
    // 발견되고, 멘션의 문장 수준 경로는 모듈 슬롯이 만든다.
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
    key: SlotKey
    slot: Slot
    definedScope: Scope
}

// 같은 문장 안에서 같은 토큰 흐름은 같은 후보 목록을 가진다. 슬롯 시도마다
// 반복되던 하위 파싱을 나눠 쓰기 위해 (토큰 흐름, 금지 슬롯 집합) 단위로
// 메모한다. 메모는 parseValue 한 번의 호출 안에서만 유효하다. 스코프가
// 바뀌면 슬롯 목록이 달라지므로 호출을 넘나들지 않는다.
//
// 메모는 요청된 만큼만 생산하는 지연 버퍼다. 같은 키의 두 번째 소비자는
// 버퍼를 처음부터 다시 읽고, 부족한 만큼만 생산기를 앞으로 당긴다. 후보를
// 미리 전부 만들지 않으므로 사용되지 않는 후보의 빌드 비용을 쓰지 않는다.
interface MemoEntry {
    buffer: ValueParseCandidate[]
    producer: Generator<ValueParseCandidate, void, unknown> | null
    done: boolean
    pulling: boolean
    error?: unknown
}

type ParseMemo = Map<string, MemoEntry>

// 테스트·계측용: 메모 버퍼에 실제로 생산되어 담긴 후보 수.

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
        .filter(([, slot]) => slot.pattern !== null)
        .map(([key, slot, definedScope]) => ({ key, slot, definedScope }))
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
    if (!memo) {
        yield* parseValueWithSlotsInner(scope, tokens, slots, bannedSlot, memo)
        return
    }

    // 재귀의 모든 간선은 토큰 흐름을 줄이거나 금지 집합을 키우므로 생산
    // 중인 키의 재진입은 일어나지 않는다. 일어나면 불변식이 깨진 것이므로
    // 조용히 후보를 잃는 대신 오류를 낸다.
    const key = memoKey(tokens, bannedSlot)
    let entry = memo.get(key)

    if (!entry) {
        entry = {
            buffer: [],
            producer: parseValueWithSlotsInner(
                scope,
                tokens,
                slots,
                bannedSlot,
                memo,
            ),
            done: false,
            pulling: false,
        }
        memo.set(key, entry)
    }

    let index = 0

    while (true) {
        if (index < entry.buffer.length) {
            yield entry.buffer[index++]
            continue
        }

        if (entry.done) {
            if (entry.error !== undefined) {
                throw entry.error
            }
            return
        }

        if (entry.pulling) {
            throw new Error('값 파서 메모 생산기에 같은 키로 재진입했습니다.')
        }

        entry.pulling = true
        try {
            const next = entry.producer!.next()
            if (next.done) {
                entry.done = true
                entry.producer = null
                return
            }
            entry.buffer.push(next.value)
            PARSE_STATS.produced++
        } catch (error) {
            // 생산 중 오류는 그 자리에 기록한다. 버퍼에 담긴 후보까지는
            // 다른 소비자도 그대로 읽고, 그 다음에서 같은 오류를 받는다.
            entry.done = true
            entry.error = error
            entry.producer = null
            throw error
        } finally {
            entry.pulling = false
        }
    }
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

    // 첫 토큰에 정적 부분으로 고정되는 패턴이 인자로 삼키는 패턴보다
    // 구체적이다. `@수학 X`가 멘션으로 먼저 읽히고, 멘션된 값을 다시
    // 부르는 해석이 이기지 않도록 정적 고정 후보를 먼저 맞춘다.
    const firstToken = tokens[0]
    const anchoredFirst =
        firstToken && firstToken.type === TOKEN_TYPE.IDENTIFIER
            ? (slot: Slot) =>
                  slot.pattern![0] instanceof Set &&
                  (slot.pattern![0] as Set<string>).has(firstToken.value)
            : () => false

    const orderedSlots = [
        ...slots.filter(({ slot }) => anchoredFirst(slot)),
        ...slots.filter(({ slot }) => !anchoredFirst(slot)),
    ]

    // 정적 부분으로 시작하는 패턴이 이 토큰에서 실제로 맞았는지 추적한다.
    // 맞은 슬롯이 있을 때만 날것의 식별자 후보를 생략한다(모호한 후보를
    // 금지하지 않기 위함이다).
    let claimedAsReference = false
    // 첫 토큰을 패턴 머리로 주장하는 슬롯이 있는지 추적한다. 멘션처럼
    // 뒤가 안 맞아도 이름 자체는 등록된 경우를 가리는 데 쓴다.
    let nameClaimedBySlot = false
    // 같은 이름은 안쪽 슬롯이 바깥을 가린다. 슬롯 열거 순서(안쪽 우선)를
    // 유지하며, 맞은 이름의 바깥 슬롯 후보는 내보내지 않는다.
    const shadowedNames = new Set<string>()

    for (const { key, slot, definedScope } of orderedSlots) {
        const headMatches =
            firstToken !== undefined &&
            firstToken.type === TOKEN_TYPE.IDENTIFIER &&
            slot.pattern![0] instanceof Set &&
            (slot.pattern![0] as Set<string>).has(firstToken.value)

        if (headMatches) {
            nameClaimedBySlot = true

            // 문장 수준 블록 호출 후보는 슬롯이 능력으로 직접 제공한다.
            const blockCall = slot.blockCallHead?.(scope, tokens)
            if (blockCall) {
                yield blockCall
            }
        }

        if (bannedSlot.has(slot)) continue
        if (slot.name !== null && shadowedNames.has(slot.name)) continue

        // 정적 부분이 토큰 흐름에 아예 없으면 맞을 수 없다. 식별자 토큰의
        // 접미사(쪼개기 후보)까지 확인하고, 없으면 인자 파싱을 시도하지
        // 않는다. 멘션 정적 부분(@파일)은 멘션 토큰과 정확히 맞는지만 본다.
        const staticsPresent = slot.pattern!.every((unit) => {
            if (typeof unit === 'symbol') return true

            return tokens.some(
                (token) =>
                    token.type === TOKEN_TYPE.IDENTIFIER &&
                    [...unit].some(
                        (name) =>
                            token.value === name || token.value.endsWith(name),
                    ),
            )
        })

        if (!staticsPresent) continue

        // 인자를 파싱할 스코프를 슬롯이 바꾸는 경우(모듈 멘션) 그 스코프로
        // 새로 탐색한다. 슬롯 목록과 메모도 그 스코프 기준으로 다시 잡힌다.
        const parseArgument = slot.argScope
            ? (parsingTokens: Token[]): ValueParseResult =>
                  parseValue(slot.argScope!(scope), parsingTokens)
            : (parsingTokens: Token[], patternIndex: number): ValueParseResult =>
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
                  )

        const valueCandidates = parseTokensFromPattern(
            scope,
            tokens,
            slot.pattern!,
            0,
            parseArgument,
        )

        let matched = false

        // Buildable이 없는 패턴 슬롯은 이름 참조로 만든다. 확장이 빌더를
        // 달지 않은 슬롯도 조용히 빠지지 않고 기존 참조 탐색과 같이 읽힌다.
        const build =
            slot[Buildable] ??
            (() => new Identifier(definedScope, key, tokens[0].value, []))

        for (const [valueMap, leftTokens] of valueCandidates) {
            matched = true

            const consumed = tokens.slice(0, tokens.length - leftTokens.length)
            const evaluable = build(valueMap)
            // 소비된 토큰은 맞춤 시점의 정보라 빌더 밖에서 채운다.
            evaluable.tokens = consumed

            yield* parseCompounds(scope, evaluable, leftTokens, parse)
            yield [evaluable, leftTokens]
        }

        if (matched) {
            if (slot.pattern![0] instanceof Set) {
                claimedAsReference = true
            }
            if (slot.name !== null) {
                shadowedNames.add(slot.name)
            }
        }
    }

    // 어떤 슬롯도 이 토큰에서 정적 부분으로 시작해 실제로 맞지 않았다면
    // 날것의 식별자 후보를 남긴다. 선언되지 않은 이름도 후보로 보존해
    // 모호성을 잃지 않는다.
    if (!claimedAsReference && tokens[0]?.type === TOKEN_TYPE.IDENTIFIER) {
        // 등록된 모듈이 없는 이름의 멘션만 파일 없음 오류 노드를 남긴다.
        // 등록된 모듈의 뒤 코드가 안 맞는 경우는 후보를 내지 않는다.
        if (tokens[0].value.startsWith('@')) {
            if (!nameClaimedBySlot) {
                const instance = new UnknownMentionTarget([tokens[0]])
                instance.parsingErrors = [
                    new FileForRunNotExistError({
                        resource: {
                            fileName: tokens[0].value.slice(1),
                            files: Object.keys(scope.session.files),
                        },
                        scope,
                        node: instance,
                    }),
                ]
                yield [instance, tokens.slice(1)]
            }
            return
        }

        const identifier = new Identifier(scope, null, tokens[0].value, [
            tokens[0],
        ])
        yield* parseCompounds(scope, identifier, tokens.slice(1), parse)
        yield [identifier, tokens.slice(1)]
    }
}

function* parseTokensFromPattern(
    scope: Scope,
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
        // 인자 자리에서 식별자 토큰을 머리+접미(조사 등)로 나눠 맞춘다.
        // 머리가 선언된 슬롯일 때만 쪼갠다.
        const argStreams =
            firstToken.type === TOKEN_TYPE.IDENTIFIER
                ? [
                      tokens,
                      ...[...splitIdentifierToken(firstToken, scope)].map(
                          ([head, suffix]) => [
                              head,
                              suffix,
                              ...tokens.slice(1),
                          ],
                      ),
                  ]
                : [tokens]

        for (const stream of argStreams) {
            for (const candidate of parse(stream, patternIndex)) {
                const [value, leftTokens] = candidate
                const nextCandidates = parseTokensFromPattern(
                    scope,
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
                scope,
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
