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

function shape(value: any): string {
    const name = value?.constructor?.name ?? typeof value
    if (name === 'Mention') return `Mention(${shape(value.value)})`
    if (name === 'FunctionInvoke') {
        return `FunctionInvoke(${shape(value.arg)})`
    }
    return name
}

// 정적 고정(멘션) 후보가 인자 삼키기 후보보다 먼저 오되, 삼키기 후보도
// 완전 후보로 남아 있어야 한다. 우선순위 부여이지 가지치기가 아니다.
test('멘션 우선이지만 베이스 컨텍스트 호출 후보도 보존된다', async () => {
    const session = new YaksokSession({ stdout() {} })
    await session.extend(math)
    const codeFile = session.addModule(
        'main',
        `약속, (가)의 제곱
    가 * 가 반환하기
(@수학 (1)의 제곱) 보여주기
`,
    )

    const results = [
        ...parseValue(codeFile.ast.scope, tokensOf('@수학 (1)의 제곱')),
    ]
    const complete = results.filter(([, left]) => left.length === 0)
    const shapes = complete.map(([value]) => shape(value))

    // 정적 고정 멘션 후보가 첫 번째 완전 후보다.
    expect(shapes.length).toBeGreaterThanOrEqual(2)
    expect(complete[0][0]).toBeInstanceOf(Mention)

    // 인자 삼키기 후보도 가지치기되지 않고 뒤에 남아 있다.
    expect(
        complete
            .slice(1)
            .some(
                ([value]) => value.constructor.name === 'FunctionInvoke',
            ),
    ).toBe(true)
})
