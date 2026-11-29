import {
    BrokenBracketError,
    MissingEvaluable,
    YaksokSession,
} from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

test('복구: 중첩된 목록에서 닫는 대괄호가 모두 없으면 각각 BrokenBracketError', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule('main', `자리표 = [1, 2, [3, 4`)

    expect(codeFile.prepareErrors.length).toBe(2)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(BrokenBracketError)
    expect(codeFile.prepareErrors[1]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 튜플 닫는 소괄호 누락', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule('main', `자리표 = (1, 2`)

    expect(codeFile.prepareErrors.length).toBe(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 사전 닫는 중괄호 누락', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule('main', `사전 = { 이름: '홍길동'`)

    expect(codeFile.prepareErrors.length).toBe(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 인덱스 닫는 대괄호 누락', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule(
        'main',
        `목록 = [1, 2, 3]
목록[1`,
    )

    expect(codeFile.prepareErrors.length).toBe(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 인덱스 대괄호만 있고 값과 닫는 괄호가 모두 없음', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule(
        'main',
        `목록 = [1, 2, 3]
목록[`,
    )

    expect(codeFile.prepareErrors.length).toBe(2)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(MissingEvaluable)
    expect(codeFile.prepareErrors[1]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 빈 인덱스 목록[]', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule(
        'main',
        `목록 = [1, 2, 3]
목록[]`,
    )

    expect(codeFile.prepareErrors.length).toBe(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(MissingEvaluable)
})

test('복구: 닫는 소괄호가 없어도 다음 줄 문장은 계속 파싱', async () => {
    const session = new YaksokSession()
    const codeFile = session.addModule(
        'main',
        `나이 = 10 + (20
나이 보여주기`,
    )

    expect(codeFile.prepareErrors.length).toBe(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(BrokenBracketError)
})

test('복구: 정상 괄호 코드는 오류 없이 실행', async () => {
    const stdout: string[] = []
    const session = new YaksokSession({
        stdout(message) {
            stdout.push(message)
        },
    })
    const codeFile = session.addModule(
        'main',
        `나이 = 10 + (20)
목록 = [1, 2, [3, 4]]
사전 = { 이름: '홍길동' }
목록[1] 보여주기`,
    )
    await codeFile.run()

    expect(codeFile.prepareErrors.length).toBe(0)
    expect(stdout.join('')).toContain('2')
})
