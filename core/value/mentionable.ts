import type { BuilderPattern, RunFrame } from '../executer/scope'
import { UserDefinedRDRule, type RDRule } from '../constant/type'
import { ObjectValue } from './base'

export const Mentionable = Symbol('Mentionable')

export interface MentionableCapability {
    readonly patterns: readonly BuilderPattern[]
    readonly blockRules?: readonly RDRule[]
    readonly frame: RunFrame
}

export interface MentionableObject {
    readonly [Mentionable]: MentionableCapability
}

export function isMentionable<T>(value: T): value is T & MentionableObject {
    return typeof value === 'object' && value !== null && Mentionable in value
}

export class ModuleValue extends ObjectValue implements MentionableObject {
    static override friendlyName = '모듈'

    readonly [Mentionable]: MentionableCapability

    constructor(frame: RunFrame) {
        super()
        this[Mentionable] = {
            patterns: frame.scope.builderPatterns,
            blockRules: frame.scope.ruleList.statement.filter(
                (rule) =>
                    UserDefinedRDRule in rule &&
                    rule[UserDefinedRDRule] === true,
            ),
            frame,
        }
    }
}
