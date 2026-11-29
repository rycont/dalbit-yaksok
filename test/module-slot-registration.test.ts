import {
    isMentionable,
    isModuleSlot,
    Mentionable,
    ModuleObject,
    YaksokSession,
} from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

test('실행한 파일은 전역 스코프에 모듈 슬롯으로 등록된다', async () => {
    const session = new YaksokSession({ stdout() {}, stderr() {} })

    const codeFile = session.addModule('모듈', `값 = 1`)
    await codeFile.run()

    const [slotKey, definedScope] = session.globalScope.findSlot('@모듈')

    expect(slotKey).not.toBeNull()
    expect(definedScope).toBe(session.globalScope)

    const slot = session.globalScope.slots.get(slotKey!)
    expect(slot && isModuleSlot(slot)).toBe(true)
    expect((slot as unknown as { moduleScope: unknown }).moduleScope).toBe(
        codeFile.ast.scope,
    )
})

test('모듈 슬롯의 값은 루트 스코프와 프레임을 담은 Mentionable 모듈 값이다', async () => {
    const session = new YaksokSession({ stdout() {}, stderr() {} })

    const codeFile = session.addModule('모듈', `값 = 1`)
    const ranFrame = await codeFile.run()

    const [slotKey] = session.globalScope.findSlot('@모듈')
    const moduleValue = session.globalFrame.get(slotKey!)

    expect(moduleValue).toBeInstanceOf(ModuleObject)
    expect(isMentionable(moduleValue)).toBe(true)

    if (!isMentionable(moduleValue)) {
        return
    }

    expect(moduleValue[Mentionable].scope).toBe(codeFile.ast.scope)
    expect(moduleValue[Mentionable].frame).toBe(ranFrame)
})

test('실행하지 않은 파일은 등록되지 않는다', () => {
    const session = new YaksokSession({ stdout() {}, stderr() {} })

    session.addModule('모듈', `값 = 1`)

    const [slotKey] = session.globalScope.findSlot('@모듈')
    expect(slotKey).toBeNull()
})

test('실행 중 오류가 난 파일은 등록되지 않는다', async () => {
    const session = new YaksokSession({ stdout() {}, stderr() {} })

    await session.addModule('모듈', `"아두이노" / 2 보여주기`).run()

    const [slotKey] = session.globalScope.findSlot('@모듈')
    expect(slotKey).toBeNull()
})

test('모듈의 상태는 멘션 사이에서 유지된다', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(message) {
            output += message + '\n'
        },
        stderr() {},
    })

    await session
        .addModule(
            '계수기',
            `횟수 = 0
약속, 부르기
    횟수 = 횟수 + 1
    횟수 반환하기`,
        )
        .run()

    const codeFile = session.addModule(
        'main',
        `(@계수기 부르기) 보여주기
(@계수기 부르기) 보여주기`,
    )

    await codeFile.run()

    expect(output).toBe('1\n2\n')
})

test('멘션 호출의 인자는 호출한 쪽 스코프에서 평가된다', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(message) {
            output += message + '\n'
        },
        stderr() {},
    })

    await session
        .addModule(
            '장치',
            `약속, (내용) 말하기
    내용 보여주기`,
        )
        .run()

    const codeFile = session.addModule(
        'main',
        `값 = "호출한 쪽"
@장치 값 말하기`,
    )

    await codeFile.run()

    expect(output).toBe('호출한 쪽\n')
})
