import {
    AmbiguousExpressionError,
    NonAtomicOperandError,
    YaksokSession,
} from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

async function run(code: string) {
    let printed = ''
    const session = new YaksokSession({
        stdout(message: string) {
            printed += message + '\n'
        },
    })
    const codeFile = session.addModule('main', code)
    await codeFile.run()
    return { codeFile, printed }
}

// ─── 경계가 수식 안으로 들어온 호출 ──────────────────────────────────────────

test('함수 호출과 비교식의 경계가 모호하면 괄호가 필요하다', () => {
    const session = new YaksokSession({ stderr() {} })
    const codeFile = session.addModule(
        'main',
        `
약속, (목록) 개수
    3 반환하기

배열 = [1, 2, 3]
만약 1 <= 배열 개수 이면
    "실행" 보여주기
`,
    )
    expect(codeFile.prepareErrors[0] instanceof AmbiguousExpressionError).toBe(
        true,
    )
})

// ─── Should NOT throw ─────────────────────────────────────────────────────────

test('예약어(만약) 뒤 단순 비교식은 오류 없음', async () => {
    // `만약 n <= 1 이면` — `만약` is a reserved keyword, not a function arg
    const { printed } = await run(`
약속, (n) 팩토리얼
    만약 n <= 1 이면
        1 반환하기
    n * ((n - 1) 팩토리얼) 반환하기

5 팩토리얼 보여주기
`)
    expect(printed).toBe('120\n')
})

test('예약어(반복) 뒤 비교식은 오류 없음', async () => {
    // `반복 i < 10 동안` — `반복` is a reserved keyword
    const { printed } = await run(`
i = 0
합계 = 0
반복 i < 5 동안
    합계 = 합계 + i
    i = i + 1
합계 보여주기
`)
    expect(printed).toBe('10\n')
})

test('괄호로 감싼 함수 결과는 오류 없음', async () => {
    // `(배열 개수) <= 5` — parentheses resolve the ambiguity
    const { printed } = await run(`
약속, (목록) 개수
    3 반환하기

배열 = [1, 2, 3]
만약 (배열 개수) <= 5 이면
    "정상" 보여주기
`)
    expect(printed).toBe('정상\n')
})

test('괄호로 감싼 호출은 비교식의 오른쪽 피연산자가 된다', async () => {
    const { codeFile, printed } = await run(`
약속, (범위) 사이 무작위 값
    1 반환하기

값 = 1 == (10 사이 무작위 값)
값 보여주기
`)
    expect(codeFile.prepareErrors).toHaveLength(0)
    expect(printed).toBe('참\n')
})

test('괄호로 호출에 넘길 수식의 범위를 정한다', async () => {
    const declaration = `약속, (값) 두배
    값 * 2 반환하기

`
    const session = new YaksokSession({ stderr() {} })
    const file = session.addModule('main', declaration + '1 + 2 두배 보여주기')
    expect(file.prepareErrors[0]).toBeInstanceOf(AmbiguousExpressionError)

    const { printed } = await run(
        declaration +
            `(1 + 2) 두배 보여주기
1 + (2 두배) 보여주기`,
    )
    expect(printed).toBe('6\n5\n')
})

test('실행 가능한 해석이 하나면 괄호 경고만 남기고 실행한다', async () => {
    const { codeFile, printed } = await run(`
약속, 결과는 (값) 입니다
    값 보여주기

결과는 1 + 2 입니다
`)
    expect(codeFile.prepareErrors).toEqual([])
    expect(codeFile.prepareWarnings[0]).toBeInstanceOf(NonAtomicOperandError)
    expect(printed).toBe('3\n')
})

test('인자가 여러 개인 호출도 수식과 경계가 겹치면 모호하다', () => {
    const session = new YaksokSession({ stderr() {} })
    const file = session.addModule(
        'main',
        `
약속, (값) 을 (곳) 에 넣기
    값 * 100 + 곳 반환하기

1 + 2 을 3 에 넣기 + 0 보여주기
`,
    )
    expect(file.prepareErrors[0]).toBeInstanceOf(AmbiguousExpressionError)
})

test('괄호 호출은 바로 앞 값을 호출하고 수식에는 명시적 괄호가 필요하다', async () => {
    const { printed } = await run(`
약속, 두배(값)
    값 * 2 반환하기

1 + 두배(2) 보여주기
`)
    expect(printed).toBe('5\n')

    const errors: Error[] = []
    const session = new YaksokSession({
        stderr: (_message, error) => errors.push(error),
    })
    const file = session.addModule('main', '(1 + 2)(3)')
    expect(file.prepareErrors).toEqual([])
    await file.run()
    expect(errors[0]?.message).toContain('호출할 수 있는 약속이 아니에요')
})
