import { YaksokSession } from '@dalbit-yaksok/core'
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

test('함수 결과를 괄호 없이 비교식에 사용 - 호출이 오른쪽 피연산자가 된다', async () => {
    // `1 <= 배열 개수` — 후보 재귀가 `배열 개수` 호출을 오른쪽 피연산자로
    // 붙인 Formula 해석을 먼저 제안하고 그대로 선택된다.
    const { codeFile, printed } = await run(`
약속, (목록) 개수
    3 반환하기

배열 = [1, 2, 3]
만약 1 <= 배열 개수 이면
    "실행" 보여주기
`)
    expect(codeFile.prepareErrors).toHaveLength(0)
    expect(printed).toBe('실행\n')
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

test('비교 연산자와 호출이 이어지면 호출이 오른쪽 피연산자에 붙는다', async () => {
    // `1 == 10 사이 무작위 값` — `10 사이 무작위 값` 호출을 오른쪽
    // 피연산자로 붙인 해석이 먼저 제안된다. 약속이 1을 반환하므로
    // 1 == 1로 평가되어 참이 된다. `(1 == 10) 사이 무작위 값` 해석을
    // 원하면 괄호로 명시한다.
    const { codeFile, printed } = await run(`
약속, (범위) 사이 무작위 값
    1 반환하기

값 = 1 == 10 사이 무작위 값
값 보여주기
`)
    expect(codeFile.prepareErrors).toHaveLength(0)
    expect(printed).toBe('참\n')
})
