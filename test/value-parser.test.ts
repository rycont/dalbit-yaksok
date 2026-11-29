import { test, expect } from 'vite-plus/test'

import {
    AmbiguousFormulaBoundary,
    RunFrame,
    TOKEN_TYPE,
    YaksokSession,
    parseValue,
    tokenize,
} from '@dalbit-yaksok/core'

async function run(code: string): Promise<string> {
    let printed = ''

    const session = new YaksokSession({
        stdout(message: string) {
            printed += message + '\n'
        },
    })

    await session.addModule('main', code).run()

    return printed
}

async function frameOf(declarations: string): Promise<RunFrame> {
    const session = new YaksokSession({ stdout() {} })
    return session.addModule('declarations', declarations).run()
}

// 값 파서가 내보내는 후보를 [노드 종류, 남은 토큰 수]로 나열한다.
// 먼저 나온 후보가 먼저 제안되는 해석이다.
function candidateShapes(code: string, frame: RunFrame): [string, number][] {
    const tokens = tokenize(code).filter(
        (t) =>
            ![
                TOKEN_TYPE.INDENT,
                TOKEN_TYPE.LINE_COMMENT,
                TOKEN_TYPE.SPACE,
                TOKEN_TYPE.NEW_LINE,
            ].includes(t.type),
    )

    return [...parseValue(tokens, frame.scope)].map(([node, left]) => [
        node.constructor.name,
        left.length,
    ])
}

test('논리 부정 - ! 접두 문법', async () => {
    const result = await run(`
바뀜 = 거짓
만약 !바뀜 이면
    "부정 성공" 보여주기
`)
    expect(result).toBe('부정 성공\n')
})

test('논리 부정 - 괄호 수식에 ! 적용', async () => {
    const result = await run(`
만약 !(1 == 2) 이면
    "ok" 보여주기
`)
    expect(result).toBe('ok\n')
})

test('연속된 인자를 가진 함수 호출', async () => {
    const result = await run(`
약속, (밑) (지수) 거듭제곱
    만약 지수 == 0 이면
        1 반환하기
    밑 * (밑 (지수 - 1) 거듭제곱) 반환하기

2 3 거듭제곱 보여주기
3 4 거듭제곱 보여주기
`)
    expect(result).toBe('8\n81\n')
})

test('연속된 인자를 가진 함수 호출 - 괄호 인자', async () => {
    const result = await run(`
약속, (밑) (지수) 거듭제곱
    밑 반환하기

(2) (3) 거듭제곱 보여주기
`)
    expect(result).toBe('2\n')
})

test('괄호 없는 수식과 함수 호출은 두 해석을 모두 제안한다', async () => {
    const frame = await frameOf(`
약속, (값) 두배
    값 * 2 반환하기
`)

    const shapes = candidateShapes('1 + 2 두배', frame)
    const complete = shapes.filter(([, left]) => left === 0)

    // 긴 후보부터: 1 + 두배(2) 해석이 먼저, 두배(1 + 2) 해석도 제안된다
    expect(complete[0][0]).toBe('Formula')
    expect(complete.map(([name]) => name)).toContain('FunctionInvoke')
})

test('괄호 없이 수식과 호출을 섞으면 경계 모호 오류를 남긴다', async () => {
    // 먼저 제안되는 해석이 호출로 끝나는 수식이므로, 기존
    // AmbiguousFormulaBoundary 규칙이 괄호를 요구한다.
    const session = new YaksokSession({ stdout() {} })
    const codeFile = session.addModule(
        'main',
        `
약속, (값) 두배
    값 * 2 반환하기

1 + 2 두배 보여주기
`,
    )

    expect.assert.instanceOf(
        codeFile.prepareErrors[0],
        AmbiguousFormulaBoundary,
    )

    const result = await run(`
약속, (값) 두배
    값 * 2 반환하기

(1 + 2) 두배 보여주기
1 + (2 두배) 보여주기
`)
    expect(result).toBe('6\n5\n')
})

test('괄호 없는 형변환을 함수 인자로 전달', async () => {
    const result = await run(`
약속, (값) 보여
    값 보여주기

"42" 을 숫자로 바꾸기 보여
`)
    expect(result).toBe('42\n')
})

test('괄호 없는 아니다를 함수 인자로 전달', async () => {
    const result = await run(`
약속, (값) 뒤집기
    값 반환하기

참 아니다 뒤집기 보여주기
`)
    expect(result).toBe('거짓\n')
})

test('형변환은 피연산자에 붙는 해석과 수식 전체에 붙는 해석을 모두 제안한다', async () => {
    const frame = await frameOf('자리 = 0')

    const shapes = candidateShapes('1 + "2" 을 숫자로 바꾸기', frame)
    const complete = shapes.filter(([, left]) => left === 0)

    // 1 + ("2" 을 숫자로 바꾸기)가 먼저, (1 + "2") 을 숫자로 바꾸기도 제안된다
    expect(complete[0][0]).toBe('Formula')
    expect(complete.map(([name]) => name)).toContain('TypeCast')

    const result = await run(`1 + "2" 을 숫자로 바꾸기 보여주기`)
    expect(result).toBe('3\n')
})

test('괄호로 감싼 수식의 형변환', async () => {
    const result = await run(`(1 + "2") 을 숫자로 바꾸기 보여주기`)
    expect(result).toBe('12\n')
})

test('값 종류 조회도 두 해석을 모두 제안한다', async () => {
    const frame = await frameOf('자리 = 0')

    const shapes = candidateShapes('1 + 2 의 값 종류', frame)
    const complete = shapes.filter(([, left]) => left === 0)

    expect(complete[0][0]).toBe('Formula')
    expect(complete.map(([name]) => name)).toContain('TypeOf')

    const result = await run(`1 + 2 의 값 종류 보여주기`)
    expect(result).toBe('1숫자\n')
})

test('인덱싱은 바로 앞 값에 붙는 해석과 수식 전체에 붙는 해석을 모두 제안한다', async () => {
    const frame = await frameOf('목록 = [10, 20]')

    const shapes = candidateShapes('1 + 목록[0]', frame)
    const complete = shapes.filter(([, left]) => left === 0)

    // 1 + 목록[0]이 먼저, (1 + 목록)[0]도 제안된다
    expect(complete[0][0]).toBe('Formula')
    expect(complete.map(([name]) => name)).toContain('IndexFetch')

    const result = await run(`
목록 = [10, 20]
1 + 목록[0] 보여주기
`)
    expect(result).toBe('11\n')
})

test('긴 호출 패턴의 인자는 바로 앞 값부터 제안된다', async () => {
    const result = await run(`
약속, (값) 을 (곳) 에 넣기
    값 * 100 + 곳 반환하기

1 + 2 을 3 에 넣기 + 0 보여주기
`)
    expect(result).toBe('204\n')
})

test('수식 결합 방향 - 같은 우선순위는 왼쪽부터', async () => {
    const result = await run(`1 - 2 - 3 보여주기`)
    expect(result).toBe('-4\n')
})

test('수식 우선순위 - 곱셈이 덧셈보다 먼저', async () => {
    const result = await run(`1 + 2 * 3 보여주기`)
    expect(result).toBe('7\n')
})

test('선언되지 않은 식별자는 접미 정적 부분을 뗀 후보를 먼저 제안한다', async () => {
    const frame = await frameOf(`
약속, (대상)에게 인사하기
    "안녕" 보여주기
철수 = "철수"
`)

    const shapes = candidateShapes('철수에게 인사하기', frame)

    // 철수 + 에게로 나눈 호출 해석이 먼저, 날것의 식별자 후보는 뒤에 둔다
    expect(shapes.filter(([, left]) => left === 0)[0][0]).toBe(
        'FunctionInvoke',
    )
    expect(shapes).toContainEqual(['Identifier', 2])

    const result = await run(`
약속, (대상)에게 인사하기
    대상 보여주기
철수 = "철수"

철수에게 인사하기
`)
    expect(result).toBe('철수\n')
})

test('아니다는 후위 단항 연산자 - 비교식 전체에 적용된다', async () => {
    const result = await run(`
(1 == 1 아니다) 보여주기
(1 == 2 아니다) 보여주기
(1 + 1 == 2 아니다) 보여주기
`)
    expect(result).toBe('거짓\n참\n거짓\n')
})

test('아니다는 비교보다 낮고 이고/이거나보다 높다', async () => {
    const result = await run(`
(거짓 이고 거짓 아니다) 보여주기
(참 이거나 참 아니다) 보여주기
(거짓 이거나 참 이고 거짓 아니다) 보여주기
(1 < 2 이고 1 == 2 아니다) 보여주기
`)
    // 거짓 이고 (거짓 아니다) = 거짓, 참 이거나 (참 아니다) = 참,
    // 거짓 이거나 (참 이고 (거짓 아니다)) = 참, (1<2) 이고 ((1==2) 아니다) = 참
    expect(result).toBe('거짓\n참\n참\n참\n')
})

test('아니다를 두 번 붙이면 원래대로', async () => {
    const result = await run(`(참 아니다 아니다) 보여주기
(거짓 이고 참 아니다 아니다) 보여주기`)
    expect(result).toBe('참\n거짓\n')
})

test('아니다가 붙은 두 읽기는 같은 평평한 항 나열이 되어 우선순위가 결정한다', async () => {
    const frame = await frameOf('자리 = 0')
    const shapes = candidateShapes('1 == 1 아니다', frame)
    const complete = shapes.filter(([, left]) => left === 0)

    // 1 == (1 아니다)와 (1 == 1) 아니다 두 읽기 모두 후보로 나오지만,
    // 둘 다 [1, ==, 1, 아니다] 항 나열이라 어느 쪽을 고르든 Formula가
    // 우선순위로 (1 == 1) 아니다를 만든다.
    expect(complete.length).toBe(2)
    expect(complete.every(([name]) => name === 'Formula')).toBe(true)
})
