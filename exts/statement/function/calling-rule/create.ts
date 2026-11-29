import { concatRuleList, RuleList, Scope, SlotKey } from '@dalbit-yaksok/core'
import { FunctionPartType, FunctionSignature, ParameterElement } from '../type'

import { createBlockRule } from './block'

export function createCallingRules(
    signature: FunctionSignature,
    scope: Scope,
    slot: SlotKey,
    parameterSlots: Map<ParameterElement, SlotKey>,
): RuleList {
    const isTrailingParameters =
        signature.headerParts.findIndex(
            (part) => part.type === FunctionPartType.parameter,
        ) ===
        signature.headerParts.length - 1

    if (!isTrailingParameters) {
        return {
            sr: [],
            rd: [],
            value: [],
        }
    }

    const blockRule = createBlockRule(scope, signature, parameterSlots, slot)

    return concatRuleList([
        blockRule,
        {
            sr: [],
            rd: [],
            value: [],
        },
    ])
}
