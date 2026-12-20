import { NotDefinedIdentifierError, YaksokSession } from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

test('예약 연산자 단어를 값 자리에 쓰면 맞는 슬롯이 없다는 오류를 남긴다', async () => {
    // `(이고)` — `이고`는 선언된 슬롯이 없는 식별자로 읽혀, 어떤 미선언
    // 식별자와 같은 "찾을 수 없다" 오류가 된다. 연산자 단어 전용 오류는
    // 두지 않는다.
    const session = new YaksokSession()
    const codeFile = session.addModule('main', `(이고) 보여주기`)

    expect(codeFile.prepareErrors.length).toBeGreaterThan(0)

    for (const childError of codeFile.prepareErrors) {
        expect.assert.instanceOf(childError, NotDefinedIdentifierError)
    }
})
