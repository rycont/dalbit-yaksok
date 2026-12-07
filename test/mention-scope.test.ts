import { YaksokSession } from '@dalbit-yaksok/core'
import { test, expect } from 'vite-plus/test'
import { FileForRunNotExistError } from '../core/error/prepare.ts'

test('MentionScope validate with invalid module', async () => {
    const session = new YaksokSession()

    // Should have error about module not found
    const codeFile = session.addModule('main', `@없는모듈 변수`)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(FileForRunNotExistError)
})

test('멘션으로 읽은 값을 변수에 대입할 수 있다', async () => {
    const session = new YaksokSession()

    await session.addModule('module', `변수 = 1`).run()
    const codeFile = session.addModule('main', `결과 = @module 변수`)
    expect(codeFile.prepareErrors).toEqual([])
    const frame = await codeFile.run()
    const [key] = frame.scope.findSlot('결과')
    expect(frame.get(key!).toPrint()).toBe('1')
})
