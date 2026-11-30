import { SlotKey } from './scope'

export type SlotPattern = (Set<string> | SlotKey)[]

export interface Slot {
    type: symbol
    name: string | null
    pattern: (Set<string> | SlotKey)[] | null
    // 들여쓰기 몸통 블록을 갖는 문장 수준 호출(이벤트 구독 등)로 쓰이는
    // 슬롯이면 true다. 멘션(@파일) 뒤에서 블록 호출 머리를 찾을 때 쓴다.
    blockCall?: boolean
}

export const ReferenceSlot = Symbol('ReferenceSlot')

export type ReferenceSlot = {
    [ReferenceSlot]: SlotKey
}

export function hasReferenceSlot<T>(thing: T): thing is T & ReferenceSlot {
    return !!(thing as any)[ReferenceSlot]
}
