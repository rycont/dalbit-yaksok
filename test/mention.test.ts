import {
    createRunFrame,
    Identifier,
    Mentionable,
    NumberValue,
    ObjectValue,
    Scope,
    YaksokSession,
} from '@dalbit-yaksok/core'
import { test, expect } from 'vite-plus/test'

test('코드 파일 없이 등록한 Mentionable에서 값을 읽는다', async () => {
    const output: string[] = []
    const session = new YaksokSession({ stdout: (line) => output.push(line) })
    const scope = new Scope({ parent: session.globalScope })
    const key = scope.addSlot({ type: Symbol('host-value'), name: '값' })
    scope.addBuilderPattern({
        pattern: [new Set(['값'])],
        build: (_args, tokens) =>
            new Identifier(scope, key, '값', tokens, false),
    })
    const frame = createRunFrame(scope, session.globalFrame)
    frame.set(key, new NumberValue(7))
    const mention = session.globalScope.addSlot({
        type: Symbol('host-mention'),
        name: '@객체',
    })
    session.globalFrame.set(
        mention,
        Object.assign(new ObjectValue(), {
            [Mentionable]: { patterns: scope.builderPatterns, frame },
        }),
    )

    await session.addModule('main', '@객체 값 보여주기').run()
    expect(output).toEqual(['7'])
})

test('Mentioning', async () => {
    let output = ''

    const session = new YaksokSession({
        stdout(message) {
            output += message + '\n'
        },
    })

    await session
        .addModule(
            '차종',
            `
KTX이음 = "KTX-이음"
무궁화호 = "무궁화호"
`,
        )
        .run()
    await session
        .addModule(
            '역간거리',
            `
약속, (역1)부터 (역2)까지
    만약 역1 == "청량리" 이고 역2 == "안동" 이면
        235.3 반환하기
    만약 역1 == "판교" 이고 역2 == "충주" 이면
        140.9 반환하기
    `,
        )
        .run()
    await session
        .addModule(
            '코레일',
            `
약속, (차종)으로 (거리)km을 이동할 때 운임
    만약 차종 == @차종 KTX이음 이면
        만약 거리 <= 60 이면
            8400 반환하기
        아니면
            8400 + (거리 - 60) * 140.2 반환하기

    만약 차종 == @차종 무궁화호 이면
        만약 거리 <= 40 이면
            2600 반환하기
        아니면
            2600 + (거리 - 40) * 65 반환하기

약속, 출발하기
    "빵빵" 보여주기
        `.trim(),
        )
        .run()
    const codeFile = session.addModule(
        'main',
        `
"청량리부터 안동까지 KTX 이음을 타면" 보여주기
(@코레일 (@차종 KTX이음)으로 (@역간거리 "청량리" 부터 "안동" 까지)km을 이동할 때 운임) + "원" 보여주기

"판교부터 충주까지 무궁화호를 타면" 보여주기
(@코레일 (@차종 무궁화호)으로 (@역간거리 "판교" 부터 "충주" 까지)km을 이동할 때 운임) + "원" 보여주기

@코레일 출발하기
        `,
    )

    await codeFile.run()

    expect(output).toBe(
        `청량리부터 안동까지 KTX 이음을 타면
32977.06원
판교부터 충주까지 무궁화호를 타면
9158.5원
빵빵
`,
    )
})

test('Mentioning with variable in parameter', async () => {
    let output = ''

    const session = new YaksokSession({
        stdout(message) {
            output += message + '\n'
        },
    })

    await session
        .addModule(
            '하랑봇',
            `약속, (내용) 말하기
    내용 + "? 어쩌라고." 보여주기

날씨 = "비"`,
        )
        .run()

    const codeFile = session.addModule(
        'main',
        `할말 = "뭐라고"
@하랑봇 할말 말하기
@하랑봇 (@하랑봇 날씨) 말하기`,
    )

    await codeFile.run()

    expect(output).toBe(`뭐라고? 어쩌라고.
비? 어쩌라고.
`)
})

test('Mentioning with inline list literal', async () => {
    let output = ''

    const session = new YaksokSession({
        stdout(message) {
            output += message + '\n'
        },
        // flags: {
        //     'disable-bracket-first-parsing': true, // 대괄호 우선 파싱 비활성화
        // },
    })

    await session
        .addModule(
            '하랑봇',
            `약속, 이렇게 (목록) 목록을 말하기
    목록 보여주기`,
        )
        .run()
    const codeFile = session.addModule(
        'main',
        `@하랑봇 이렇게 ["사과", "바나나", "체리"] 목록을 말하기`,
    )

    await codeFile.run()

    expect(output).toBe(`[사과, 바나나, 체리]
`)
})
