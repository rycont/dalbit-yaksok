import {
    YaksokSession,
    NumberValue,
    ListValue,
    EmptyValue,
    createRunFrame,
} from '@dalbit-yaksok/core'
import { test, expect } from 'vite-plus/test'

test('기본 표현식 반응성 전파 (SetVariable + Formula + Print)', async () => {
    const outputs: string[] = []
    const session = new YaksokSession({
        stdout: (msg) => outputs.push(msg),
    })

    const code = `
a = 10
b = a + 5
b 보여주기
`.trim()

    const file = session.addModule('main', code)
    expect(file.prepareErrors).toHaveLength(0)

    const frame = createRunFrame(
        file.ast.scope,
        session.baseFrame ?? session.globalFrame,
    )
    const dispose = await file.ast.executeReactive(frame)

    expect(outputs).toEqual(['15'])

    const [slotA] = file.ast.scope.findSlot('a')
    const [slotB] = file.ast.scope.findSlot('b')
    expect(slotA).not.toBeNull()
    expect(slotB).not.toBeNull()

    frame.set(slotA!, new NumberValue(20))
    await new Promise((r) => setTimeout(r, 20))

    expect((frame.get(slotB!) as NumberValue).value).toBe(25)
    expect(outputs).toEqual(['15', '25'])

    await dispose()
})

test('Mutable Operation 스택 순서 보존 (+=, *=)', async () => {
    const outputs: string[] = []
    const session = new YaksokSession({
        stdout: (msg) => outputs.push(msg),
    })

    const code = `
x = 10
y = 2
x += y
x *= 3
x 보여주기
`.trim()

    const file = session.addModule('main', code)
    expect(file.prepareErrors).toHaveLength(0)

    const frame = createRunFrame(
        file.ast.scope,
        session.baseFrame ?? session.globalFrame,
    )
    const dispose = await file.ast.executeReactive(frame)

    expect(outputs).toEqual(['36'])

    const [slotX] = file.ast.scope.findSlot('x')
    const [slotY] = file.ast.scope.findSlot('y')
    expect(slotX).not.toBeNull()
    expect(slotY).not.toBeNull()

    frame.set(slotY!, new NumberValue(5))
    await new Promise((r) => setTimeout(r, 20))

    expect((frame.get(slotX!) as NumberValue).value).toBe(45)
    expect(outputs).toEqual(['36', '45'])

    frame.set(slotY!, new NumberValue(0))
    await new Promise((r) => setTimeout(r, 20))

    expect((frame.get(slotX!) as NumberValue).value).toBe(30)
    expect(outputs).toEqual(['36', '45', '30'])

    await dispose()
})

test('ListLoop 자식 프레임에서 바깥 변수 Mutation 및 Cleanup', async () => {
    const outputs: string[] = []
    const session = new YaksokSession({
        stdout: (msg) => outputs.push(msg),
    })

    const code = `
목록 = [1, 2, 3]
합계 = 0
목록 의 원소 마다 반복
    합계 += 원소
합계 보여주기
`.trim()

    const file = session.addModule('main', code)
    expect(file.prepareErrors).toHaveLength(0)

    const frame = createRunFrame(
        file.ast.scope,
        session.baseFrame ?? session.globalFrame,
    )
    const dispose = await file.ast.executeReactive(frame)

    expect(outputs).toEqual(['6'])

    const [slotList] = file.ast.scope.findSlot('목록')
    const [slotSum] = file.ast.scope.findSlot('합계')
    expect(slotList).not.toBeNull()
    expect(slotSum).not.toBeNull()

    frame.set(
        slotList!,
        new ListValue([new NumberValue(10), new NumberValue(20)]),
    )
    await new Promise((r) => setTimeout(r, 30))

    expect((frame.get(slotSum!) as NumberValue).value).toBe(30)
    expect(outputs).toEqual(['6', '30'])

    await dispose()
    expect(frame.get(slotSum!)).toBeInstanceOf(EmptyValue)
})
