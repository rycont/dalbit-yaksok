import { test, expect } from 'vite-plus/test'

import {
    Mention,
    TOKEN_TYPE,
    YaksokSession,
    parseValue,
    tokenize,
} from '@dalbit-yaksok/core'
import { math } from '../exts/math/mod.ts'

function tokensOf(code: string) {
    return tokenize(code).filter(
        (t) =>
            ![
                TOKEN_TYPE.INDENT,
                TOKEN_TYPE.LINE_COMMENT,
                TOKEN_TYPE.SPACE,
                TOKEN_TYPE.NEW_LINE,
            ].includes(t.type),
    )
}

// 선언되지 않은 식별자도 수식 결합 후보를 가져야 한다(날것 식별자 후보가
// compound 경로를 거치지 않던 회귀 방지).
test('미선언 식별자도 수식 후보를 만든다', async () => {
    const session = new YaksokSession({ stdout() {} })
    const codeFile = session.addModule('main', `미선언 + 1 보여주기`)
    const results = [...parseValue(codeFile.ast.scope, tokensOf('미선언 + 1'))]
    const complete = results.filter(([, left]) => left.length === 0)
    expect(
        complete.some(([value]) => value.constructor.name === 'Formula'),
    ).toBe(true)
})

// 같은 이름은 안쪽 슬롯이 바깥을 가린다.
test('안쪽 슬롯이 같은 이름의 바깥 슬롯을 가린다', async () => {
    const session = new YaksokSession({ stdout() {} })
    let output = ''
    session.stdout = (v) => {
        output += v + '\n'
    }
    const codeFile = session.addModule(
        'main',
        `값 = 1
약속, 확인하기
    값 = 2
    값 보여주기
확인하기
`,
    )
    await codeFile.run()
    expect(output.trim()).toBe('2')
})

// '@' 뒤에 숫자로 시작하는 이름도 기존 MENTION 토큰화와 같이 하나의
// 식별자 토큰이다(토큰화 수준 동치; @숫자 모듈 참조 실패는 베이스라인과
// 동일한 기존 동작이다).
test('숫자로 시작하는 멘션도 하나의 식별자로 토큰화된다', () => {
    const tokens = tokensOf('@1반 값')
    expect(tokens[0].type).toBe(TOKEN_TYPE.IDENTIFIER)
    expect(tokens[0].value).toBe('@1반')
})
