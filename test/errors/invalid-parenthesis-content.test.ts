import { CannotParseError, YaksokSession } from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

test('괄호 안의 잘못된 값만 파싱 오류로 표시한다', () => {
    const session = new YaksokSession({ stderr() {} })
    const codeFile = session.addModule('main', `(이고)`)

    expect(codeFile.prepareErrors).toHaveLength(1)
    expect(codeFile.prepareErrors[0]).toBeInstanceOf(CannotParseError)
    expect(codeFile.prepareErrors[0].tokens?.map((token) => token.value)).toEqual([
        '이고',
    ])
})
