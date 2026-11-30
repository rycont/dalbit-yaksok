import { test, expect } from 'vite-plus/test'

import {
    RunFrame,
    TOKEN_TYPE,
    YaksokSession,
    parseValue,
    tokenize,
} from '@dalbit-yaksok/core'
import { math } from '../exts/math/mod.ts'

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
