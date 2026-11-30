import type { Evaluable } from '../node/base'
import type { SlotKey } from './scope'

export type SlotPattern = (Set<string> | SlotKey)[]

export const Buildable = Symbol('Buildable')

// 패턴 매칭이 끝난 슬롯이 Evaluable을 만드는 지점. valueMap은 인자 자리
// (SlotKey 유닛)별로 맞춰진 값이다. 스코프와 슬롯 키처럼 등록 시점에 정해
// 지는 정보는 팩토리 클로저가 담고, 소비된 토큰처럼 맞춤 시점의 정보는
// 탐색기가 만든 뒤 노드에 채운다.
export interface Slot {
    type: symbol
    name: string | null
    pattern: (Set<string> | SlotKey)[] | null
    [Buildable]?: (valueMap?: Map<SlotKey, Evaluable>) => Evaluable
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
