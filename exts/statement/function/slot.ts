import { Evaluable, Node, Scope, Slot, Token } from '@dalbit-yaksok/core'

export const FUNCTION_SLOT_TYPE = Symbol('function')

export interface FunctionSlot extends Slot {
    readonly type: typeof FUNCTION_SLOT_TYPE
    readonly name: string
    // 맞춰진 호출 패턴의 인자들로 호출 노드를 만든다. 패턴을 소유한 함수
    // 확장만 이 책임을 가지며, 기본 Slot 계약에는 포함되지 않는다.
    invoke?: (
        callScope: Scope,
        matchedNodes: Node[],
        tokens: Token[],
    ) => Evaluable
}

export function createFunctionSlot(name: string): FunctionSlot {
    return {
        type: FUNCTION_SLOT_TYPE,
        name: name,
        pattern: null,
    }
}

export const PARAMETER_SLOT_TYPE = Symbol('parameter')

export interface ParameterSlot {
    readonly type: typeof PARAMETER_SLOT_TYPE
    readonly name: string
    readonly optional?: boolean
}

export function createParameterSlot(
    name: string,
    optional?: boolean,
): ParameterSlot & Slot {
    return {
        type: PARAMETER_SLOT_TYPE,
        optional,
        name,
        // 매개변수도 이름 하나짜리 패턴을 가져 변수와 같은 패턴 기반
        // 탐색으로 찾는다. 참조 빌더는 등록 시점에 attachReferenceBuilder가
        // 단다.
        pattern: [new Set([name])],
    }
}

export const CALLBACK_FUNCTION_SLOT_TYPE = Symbol('callbackFunction')

export interface CallbackFunctionSlot extends Slot {
    readonly type: typeof CALLBACK_FUNCTION_SLOT_TYPE
}

export function createCallbackFunctionSlot(): CallbackFunctionSlot {
    return {
        type: CALLBACK_FUNCTION_SLOT_TYPE,
        name: null,
        pattern: null,
    }
}
