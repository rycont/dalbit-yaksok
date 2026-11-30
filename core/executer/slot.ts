import type { Evaluable } from '../node/base'
import type { Token } from '../prepare/tokenize/token.ts'
import type { Scope, SlotKey } from './scope'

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
    // 인자 자리를 파싱할 스코프를 바꾼다. 모듈 멘션처럼 뒤의 코드가 다른
    // 스코프의 선언을 봐야 할 때 쓴다. 없으면 호출한 쪽 스코프를 쓴다.
    argScope?: (scope: Scope) => Scope
    // 들여쓰기 몸통 블록을 갖는 문장 수준 호출의 머리 후보를 만든다.
    // 값 패턴 매칭으로는 표현할 수 없어(여러 줄 소비) 슬롯이 등록 시점에
    // 클로저로 제공한다. 없으면 블록 호출 후보를 만들지 않는다.
    blockCallHead?: (
        scope: Scope,
        tokens: Token[],
    ) => [Evaluable, Token[]] | null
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
