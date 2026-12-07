import {
    CannotParseError,
    ExpectedPatternTokenError,
    YaksokSession,
} from '@dalbit-yaksok/core'
import { expect, test } from 'vite-plus/test'

const declarations = `약속, 한번도 본 적 없는 나라 (이름) 만들기
    이름 보여주기
약속, 한번도 본 적 없는 학교 (이름) 만들기
    이름 보여주기
약속, 한번도 본 적 있는 사람 (이름) 만들기
    이름 보여주기

`

test('가장 멀리 맞은 호출 패턴들의 고정어를 한 오류로 보고한다', () => {
    const session = new YaksokSession({ stderr() {} })
    const file = session.addModule(
        'main',
        declarations + `한번도 본 적 없는 인생 '어딨음?'만들기`,
    )

    expect(file.prepareErrors).toHaveLength(1)
    const [error] = file.prepareErrors
    expect(error).toBeInstanceOf(ExpectedPatternTokenError)
    expect(error.message).toBe(
        "'한번도 본 적 없는' 다음에는 '나라' 또는 '학교'가 와야 해요.",
    )
    expect(error.tokens?.map((token) => token.value)).toEqual(['인생'])
})

test('다른 호출 패턴이 실패해도 정상 호출은 실행한다', async () => {
    const output: string[] = []
    const session = new YaksokSession({ stdout: (line) => output.push(line) })
    const file = session.addModule(
        'main',
        declarations + `한번도 본 적 없는 학교 '달빛' 만들기`,
    )

    await file.run()
    expect(output).toEqual(['달빛'])
})

test('복구 인자는 다음 고정어 앞까지만 소비한다', () => {
    const session = new YaksokSession({ stderr() {} })
    const file = session.addModule(
        'main',
        `
약속, (대상) 에게 인사하기
    대상 보여주기

알 수 없는 사람 에게 인사하기
`,
    )

    expect(file.prepareErrors).toHaveLength(1)
    const [error] = file.prepareErrors
    expect(error).toBeInstanceOf(CannotParseError)
    expect(error.tokens?.map((token) => token.value)).toEqual([
        '알',
        '수',
        '없는',
        '사람',
    ])
})
