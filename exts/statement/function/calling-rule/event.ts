import { FunctionSignature, ParameterElement } from '../type'
import {
    Evaluable,
    Node,
    RDRule,
    RuleList,
    Scope,
    SlotKey,
    Token,
} from '@dalbit-yaksok/core'
import { createInvokingArgumentsFactory } from './pattern'
import { matchCallPattern } from './match'
import { SubscribeEvent } from '../node/event'
import { InvokingArguments } from '../node/arguments'
import { FunctionSlot } from '../slot'

// 이벤트 구독 문장(<이벤트 호출> + 들여쓰기 몸통 블록)을 맞추는 RD 규칙을
// 만든다. 호출 머리는 선언 때 슬롯에 기록된 호출 패턴으로 맞추고, 몸통은
// 구독 문장이 놓인 스코프를 부모로 하는 자식 스코프에서 파싱한다. 그래야
// 몸통이 바깥 변수를 읽고 쓸 수 있다.
export function createEventSubscriptionRules(
    signature: FunctionSignature,
    eventSlotKey: SlotKey,
    declaredScope: Scope,
    parameterSlots: Map<ParameterElement, SlotKey>,
    callbackSlotKey: SlotKey,
): RuleList {
    const invokingArgumentsFactory = createInvokingArgumentsFactory(
        declaredScope,
        signature,
        parameterSlots,
    )

    const rdRule: RDRule = {
        name: SubscribeEvent.friendlyName,
        factory(code, parse, scope) {
            const [line, headerConsumed] = code.consume()

            const eventSlot = declaredScope.slots.get(eventSlotKey) as
                | FunctionSlot
                | undefined
            const pattern = eventSlot?.pattern

            if (!eventSlot || !pattern) {
                return null
            }

            // matchCallPattern은 패턴이 전부 맞을 때마다 슬롯의 invoke로
            // 노드를 만든다. 구독 문장은 FunctionInvoke가 아니라
            // SubscribeEvent를 만들어야 하므로, invoke 대신 맞춰진 노드만
            // 받아 두고 첫 번째 완전 매치(나머지 토큰 없음)를 쓴다.
            let matchedNodes: Node[] | null = null

            const probeSlot = {
                ...eventSlot,
                pattern,
                invoke: (
                    _callScope: Scope,
                    nodes: Node[],
                    _tokens: Token[],
                ): Evaluable => {
                    matchedNodes = nodes

                    return nodes[0] as Evaluable
                },
            }

            let invokingArguments: InvokingArguments | null = null

            for (const [, rest] of matchCallPattern(
                probeSlot,
                line.validTokens,
                scope,
            )) {
                if (rest.length !== 0 || !matchedNodes) {
                    continue
                }

                invokingArguments = invokingArgumentsFactory(matchedNodes)
                break
            }

            if (!invokingArguments) {
                return null
            }

            const [bodyTokens, bodyConsumed] = headerConsumed.block.consume()

            const childScope = new Scope({
                parent: scope,
            })

            const instance = new SubscribeEvent(
                declaredScope,
                eventSlotKey,
                callbackSlotKey,
                parse.statement(bodyTokens, childScope),
                invokingArguments,
                line.validTokens,
            )

            return {
                instance,
                consumed: bodyConsumed,
            }
        },
    }

    return {
        sr: [],
        statement: [rdRule],
        value: [],
    }
}
