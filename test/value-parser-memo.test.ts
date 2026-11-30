import { test, expect } from 'vite-plus/test'

import {
    Buildable,
    EmptyLiteral,
    RunFrame,
    Scope,
    Slot,
    SlotKey,
    TOKEN_TYPE,
    YaksokSession,
    parseValue,
    tokenize,
} from '@dalbit-yaksok/core'
import { math } from '../exts/math/mod.ts'
import { PARSE_STATS } from '../core/prepare/parse/values/parse-stats.ts'

async function frameOf(
    declarations: string,
    useMath = false,
): Promise<RunFrame> {
    const session = new YaksokSession({ stdout() {} })
    if (useMath) {
        await session.extend(math)
    }
    return session.addModule('declarations', declarations).run()
}

function shapes(
    code: string,
    frame: RunFrame,
    useMemo: boolean,
): [string, string, number][] {
    const tokens = tokenize(code).filter(
        (t) =>
            ![
                TOKEN_TYPE.INDENT,
                TOKEN_TYPE.LINE_COMMENT,
                TOKEN_TYPE.SPACE,
                TOKEN_TYPE.NEW_LINE,
            ].includes(t.type),
    )

    // 후보의 노드 종류·값·남은 토큰 수를 나열한다. 순서까지 같아야 한다.
    return [...parseValue(frame.scope, tokens, useMemo)].map(
        ([node, left]) => [node.constructor.name, String(node.value ?? ''), left.length],
    )
}

// 메모이제이션은 결과를 바꾸지 않아야 한다: 켜고 끈 후보 나열이 완전히
// 같아야 한다. 같은 하위 흐름이 금지 집합을 달리하며 반복되는 입력들을
// 고른다.
const CASES: [string, string, boolean][] = [
    // [선언부, 파싱할 코드, 수학 확장 여부]
    ['1 보여주기', '1 + 2 * 3', false],
    ['1 보여주기', '1 + 2 + 3 + 4', false],
    [
        `약속, (값) 두배
    값 * 2 반환하기
`,
        '1 + 2 두배',
        false,
    ],
    [
        `철수 = "철수"
약속, (대상)에게 인사하기
    대상 보여주기
`,
        '철수에게 인사하기',
        false,
    ],
    [
        `먹을_음식 = "유부초밥"
먹일_사람 = "현수"
약속, (음식)을/를 (사람)와/과 먹기
    음식 보여주기
`,
        '먹을_음식을 먹일_사람과 먹기',
        false,
    ],
    ['1 보여주기', '((1)의 절댓값 + (2)의 절댓값)의 절댓값', true],
    ['1 보여주기', '((가)의 제곱 + (나)의 제곱)의 제곱근', true],
]

test('메모 on/off 후보 나열이 같다', async () => {
    for (const [declarations, code, useMath] of CASES) {
        const frame = await frameOf(declarations, useMath)
        const withMemo = shapes(code, frame, true)
        const withoutMemo = shapes(code, frame, false)

        expect(withoutMemo.length).toBeGreaterThan(0)
        expect(withMemo).toEqual(withoutMemo)
    }
})

test('메모가 켜진 상태에서 같은 하위 흐름의 두 해석이 모두 남는다', async () => {
    const frame = await frameOf('1 보여주기', true)
    const tokens = tokenize('@수학 (1)의 절댓값').filter(
        (t) =>
            ![
                TOKEN_TYPE.INDENT,
                TOKEN_TYPE.LINE_COMMENT,
                TOKEN_TYPE.SPACE,
                TOKEN_TYPE.NEW_LINE,
            ].includes(t.type),
    )

    const candidates = [...parseValue(frame.scope, tokens, true)]

    // 부분 해석(나머지 있음)과 전체 해석이 모두 남고, 전체 해석은 멘션
    // 안에 약속 호출을 감싼다.
    expect(candidates.some(([, left]) => left.length > 0)).toBe(true)
    const complete = candidates.find(([, left]) => left.length === 0)
    expect(complete).toBeDefined()
    expect(complete![0].constructor.name).toBe('Mention')
    expect(
        (complete![0] as unknown as { instance: unknown }).instance,
    ).toBeDefined()
    expect(
        (complete![0] as unknown as { instance: { constructor: { name: string } } })
            .instance.constructor.name,
    ).toBe('FunctionInvoke')
})

function tokensOf(code: string) {
    return tokenize(code).filter(
        (t) =>
            ![
                TOKEN_TYPE.INDENT,
                TOKEN_TYPE.LINE_COMMENT,
                TOKEN_TYPE.SPACE,
                TOKEN_TYPE.NEW_LINE,
            ].includes(t.type),
    )
}

test('메모는 요청된 후보만 생산한다 (첫 후보가 전부를 만들지 않는다)', async () => {
    const frame = await frameOf(`약속, (값) 두배
    값 * 2 반환하기
`)
    const tokens = tokensOf('1 두배')

    const gen = parseValue(frame.scope, tokens, true)
    PARSE_STATS.produced = 0

    const first = gen.next()
    expect(first.done).toBe(false)
    if (first.done) return
    expect(first.value[0].constructor.name).toBe('NumberLiteral')

    // 첫 후보를 꺼낸 시점에 나머지 후보(호출 해석)까지 만들어지지
    // 않는다.
    expect(PARSE_STATS.produced).toBe(1)

    gen.return(undefined)
})

test('메모 생산 중 오류는 같은 자리에서 다시 던져진다', async () => {
    const frame = await frameOf('1 보여주기')
    const scope = new Scope({ parent: frame.scope })
    const normalSlot: Slot = {
        type: Symbol('normal'),
        name: '폭탄',
        pattern: [new Set(['폭탄'])],
    }
    const throwingSlot: Slot = {
        type: Symbol('throwing'),
        name: '폭탄2',
        pattern: [new Set(['폭탄'])],
    }

    normalSlot[Buildable] = () => new EmptyLiteral([])
    throwingSlot[Buildable] = () => {
        throw new Error('빌드 실패')
    }

    scope.addSlot(normalSlot)
    scope.addSlot(throwingSlot)

    for (let attempt = 0; attempt < 2; attempt++) {
        const gen = parseValue(scope, tokensOf('폭탄'), true)
        const first = gen.next()
        if (first.done) throw new Error('후보가 있어야 한다')
        expect(first.value[0].constructor.name).toBe('EmptyLiteral')
        expect(() => gen.next()).toThrow('빌드 실패')
    }
})

test('중첩 호출 경로는 재진입 가드 없이 정상 동작한다', async () => {
    const frame = await frameOf('1 보여주기')
    const scope = new Scope({ parent: frame.scope })
    const inner: Slot = {
        type: Symbol('f'),
        name: '감싸기',
        pattern: [new Set(['감싸기']), Symbol('arg') as SlotKey],
    }
    inner[Buildable] = () => new EmptyLiteral([])
    scope.addSlot(inner)

    const gen = parseValue(scope, tokensOf('감싸기 감싸기'), true)
    expect(() => [...gen]).not.toThrow()
})
