import { YaksokSession, IndexedValue, NumberValue } from '@dalbit-yaksok/core'
import { test, expect, assert } from 'vite-plus/test'

test('Dictionary literal accepts numeric keys', async () => {
    const session = new YaksokSession()
    const frame = await session
        .addModule(
            'main',
            `소인수 = {
    2: 0,
    3: 0,
    5: 0,
    7: 0
}

소인수 보여주기`,
        )
        .run()
    const value = frame.get(frame.scope.findSlot('소인수')[0]!)
    assert(value instanceof IndexedValue)

    for (const key of [2, 3, 5, 7]) {
        const storedValue = value.getItem(key) as NumberValue
        expect(storedValue.value).toBe(0)
    }
})

test('중복 키의 값도 모두 평가하고 마지막 값을 저장한다', async () => {
    const output: string[] = []
    const session = new YaksokSession({ stdout: (line) => output.push(line) })
    const frame = await session
        .addModule(
            'main',
            `
약속, 기록하기(값)
    값 보여주기
    값 반환하기

결과 = { 2: 기록하기(10), 2: 기록하기(20) }
`,
        )
        .run()

    expect(output.sort()).toEqual(['10', '20'])
    const value = frame.get(frame.scope.findSlot('결과')[0]!)
    assert(value instanceof IndexedValue)
    expect(value.getItem(2).toPrint()).toBe('20')
})
