import { RunFrame, Scope, ValueType } from '@dalbit-yaksok/core'

export const Mentionable = Symbol('Mentionable')

// 멘션할 수 있는 값이 제공하는 인터페이스다. 스코프는 그 모듈에서 어떤
// 이름과 패턴을 쓸 수 있는지, 프레임은 실행이 끝난 실제 값을 가진다.
export interface MentionableCapability {
    readonly scope: Scope
    readonly frame: RunFrame
}

export interface MentionableObject {
    readonly [Mentionable]: MentionableCapability
}

export function isMentionable<T>(value: T): value is T & MentionableObject {
    return typeof value === 'object' && value !== null && Mentionable in value
}

export class ModuleObject extends ValueType implements MentionableObject {
    static override friendlyName = '모듈'

    public readonly [Mentionable]: MentionableCapability

    constructor(scope: Scope, frame: RunFrame) {
        super()
        this[Mentionable] = { scope, frame }
    }

    override toPrint(): string {
        return '모듈'
    }
}
