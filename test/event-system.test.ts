import { dalbitToJS, RunFrame, YaksokSession } from '@dalbit-yaksok/core'
import { test, expect } from 'vite-plus/test'

test('멘션 이벤트의 머리 인자와 콜백은 구독자 스코프를 사용한다', async () => {
    const output: string[] = []
    const session = new YaksokSession({ stdout: (line) => output.push(line) })
    await session
        .addModule(
            '장치',
            `
값 = 99
이벤트(TEST_EVENT), 테스트 (인자) 이벤트
`,
        )
        .run()

    const received: unknown[] = []
    session.eventCreation.sub(
        'TEST_EVENT',
        async (args, callback, terminate) => {
            received.push(dalbitToJS(args.get('인자')!))
            await callback()
            terminate()
        },
    )

    await session
        .addModule(
            'main',
            `
값 = 9
@장치 테스트 값 이벤트
    값 보여주기
`,
        )
        .run()

    expect(received).toEqual([9])
    expect(output).toEqual(['9'])
})

test('이벤트 구독 및 실행', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

테스트 이벤트
    "이벤트 실행됨" 보여주기
`,
    )

    // Run the module. It should register the event listener.

    session.eventCreation.sub('TEST_EVENT', async (_, callback, terminate) => {
        await callback()
        await callback()
        await callback()

        terminate()
    })

    await codeFile.run()

    expect(output).toBe('이벤트 실행됨\n이벤트 실행됨\n이벤트 실행됨\n')
})

test('여러 이벤트 구독 및 실행', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 (A) 이벤트

테스트 "1" 이벤트
    "이벤트 1 실행됨" 보여주기

테스트 "2" 이벤트
    "이벤트 2 실행됨" 보여주기
`,
    )

    // Run the module. It should register the event listener.

    session.eventCreation.sub(
        'TEST_EVENT',
        async (args, callback, terminate) => {
            if (dalbitToJS(args.get('A')!) === '1') {
                await callback()
                terminate()
            }

            if (dalbitToJS(args.get('A')!) === '2') {
                await new Promise((ok) => setTimeout(ok, 100))
                await callback()

                terminate()
            }
        },
    )

    await codeFile.run()

    expect(output).toBe('이벤트 1 실행됨\n이벤트 2 실행됨\n')
})

test('이벤트 구독 시 subscriber target 정보 전달', async () => {
    const session = new YaksokSession()

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

테스트 이벤트
    "실행" 보여주기
`,
    )

    let receivedFrame: RunFrame | null = null as unknown as RunFrame | null

    session.eventCreation.sub(
        'TEST_EVENT',
        (_args, callback, terminate, frame) => {
            receivedFrame = frame

            void callback()
            terminate()
        },
    )

    await codeFile.run()

    expect.assert.isNotNull(receivedFrame)
    expect(receivedFrame.scope.slots.size).toBe(1)
    expect(
        receivedFrame.get(receivedFrame.scope.slots.keys().toArray()[0]),
    ).toBeDefined()
})

test('이벤트 밖에서 선언된 변수를 이벤트 안에서 읽기', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

메시지 = "안녕하세요"

테스트 이벤트
    메시지 보여주기
`,
    )

    session.eventCreation.sub('TEST_EVENT', async (_, callback, terminate) => {
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('안녕하세요\n')
})

test('이벤트 안에서 외부 변수를 조건문에 사용하기', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

상태 = "정지 중"

테스트 이벤트
    만약 상태 == "정지 중" 이면
        "출발" 보여주기
        상태 = "가는 중"
    아니면
        "정지" 보여주기
        상태 = "정지 중"
`,
    )

    session.eventCreation.sub('TEST_EVENT', async (_, callback, terminate) => {
        await callback()
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('출발\n정지\n')
})

test('이벤트 안에서 외부 변수를 조건문에 사용하기 (단일 콜백)', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

상태 = "정지 중"

테스트 이벤트
    만약 상태 == "정지 중" 이면
        "출발" 보여주기
`,
    )

    session.eventCreation.sub('TEST_EVENT', async (_, callback, terminate) => {
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('출발\n')
})

test('@mention 이벤트에서 외부 변수를 조건문에 사용하기', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    await session
        .addModule(
            'device',
            `
이벤트(BUTTON_PRESSED), 버튼 눌렀을 때
`,
        )
        .run()
    const codeFile = session.addModule(
        'main',
        `
상태 = "정지 중"

@device 버튼 눌렀을 때
    만약 상태 == "정지 중" 이면
        "출발" 보여주기
        상태 = "가는 중"
    아니면
        "정지" 보여주기
        상태 = "정지 중"
`,
    )

    session.eventCreation.sub(
        'BUTTON_PRESSED',
        async (_, callback, terminate) => {
            await callback()
            await callback()
            terminate()
        },
    )

    await codeFile.run()

    expect(output).toBe('출발\n정지\n')
})

test('이벤트 안에서 외부 변수 수정하기', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(TEST_EVENT), 테스트 이벤트

상태 = "정지 중"

테스트 이벤트
    상태 보여주기
    상태 = "가는 중"
    상태 보여주기
`,
    )

    session.eventCreation.sub('TEST_EVENT', async (_, callback, terminate) => {
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('정지 중\n가는 중\n')
})

test('한 단어 이벤트 구독 및 실행', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    const codeFile = session.addModule(
        'main',
        `
이벤트(PING), 삑

삑
    "울림" 보여주기
`,
    )

    session.eventCreation.sub('PING', async (_, callback, terminate) => {
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('울림\n')
})

test('한 단어 이벤트를 @mention으로 구독하기', async () => {
    let output = ''
    const session = new YaksokSession({
        stdout(value) {
            output += value + '\n'
        },
    })

    await session
        .addModule(
            'device',
            `
이벤트(PING), 삑
`,
        )
        .run()

    const codeFile = session.addModule(
        'main',
        `
@device 삑
    "울림" 보여주기
`,
    )

    session.eventCreation.sub('PING', async (_, callback, terminate) => {
        await callback()
        terminate()
    })

    await codeFile.run()

    expect(output).toBe('울림\n')
})
