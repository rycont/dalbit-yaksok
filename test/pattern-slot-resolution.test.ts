import { expect, test } from 'vite-plus/test'
import { YaksokSession } from '@dalbit-yaksok/core'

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

test('변수와 같은 정적 부분을 가진 약속이 공존하면 인자 유무로 갈린다', async () => {
    // 변수 `두배`는 이름 하나짜리 패턴, 약속 `(값) 두배`는 인자로 시작하는
    // 패턴. 둘 다 패턴 기반 탐색으로 찾되, 앞에 인자가 없으면 변수 참조,
    // 있으면 호출이 선택된다.
    const result = await run(`
약속, (값) 두배
    값 * 2 반환하기

두배 = 10
두배 보여주기
3 두배 보여주기
`)
    expect(result).toBe('10\n6\n')
})

test('인자 없는 약속은 이름만으로 패턴이 맞아 참조되고 실행된다', async () => {
    const result = await run(`
약속, 인사
    "안녕" 반환하기

인사 보여주기
`)
    expect(result).toBe('안녕\n')
})

test('안쪽 스코프의 슬롯이 같은 이름의 바깥 슬롯을 가린다', async () => {
    // 매개변수는 약속 몸통의 안쪽 스코프에 만들어지므로 몸통 안에서는
    // 같은 이름의 바깥 변수를 가린다.
    const result = await run(`
값 = 1
약속, (값) 시험
    값 보여주기

5 시험
값 보여주기
`)
    expect(result).toBe('5\n1\n')
})

test('모듈 슬롯도 멘션 이름 하나짜리 패턴으로 찾는다', async () => {
    let printed = ''

    const session = new YaksokSession({
        stdout(message: string) {
            printed += message + '\n'
        },
    })

    await session.addModule('모듈', `값 = 42`).run()
    await session.addModule('main', `@모듈 값 보여주기`).run()

    expect(printed).toBe('42\n')
})
