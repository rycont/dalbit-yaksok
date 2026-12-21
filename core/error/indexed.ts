import {
    blue,
    bold,
    dim,
    Evaluable,
    evaluableToText,
    ListValue,
    Node,
    Position,
    Scope,
    StringValue,
    Token,
    ValueType,
    valueTypeToText,
    YaksokError,
} from '@dalbit-yaksok/core'

export class IndexKeyNotFoundError extends YaksokError {
    constructor(props: {
        position?: Position
        resource: {
            index: string | number
            target: ValueType
        }
        tokens?: readonly Token[]
    }) {
        super(props)
        this.message = `${valueTypeToText(props.resource.target)}에는 ${
            bold(props.resource.index) +
            dim(
                `(${typeof props.resource.index === 'number' ? '숫자' : '문자'})`,
            )
        }라는 값이 없어요. `
    }
}

export class NotProperIndexKeyType extends YaksokError<{
    index: ValueType
    targetNode?: Node
    targetValue?: ValueType
}> {
    constructor(props?: {
        resource: {
            index: ValueType
            targetNode?: Node
            targetValue?: ValueType
        }
        tokens?: readonly Token[]
        scope?: Scope
    }) {
        super(props || {})
    }

    override get message() {
        return `${bold(blue(this.resource.targetNode?.tokens.map((t) => t.value).join('') || ''))}에 담긴 값은 ${this.resource.targetValue instanceof ListValue ? '숫자' : '문자'}로 값을 꺼낼 수 있어요.`
    }
}

export class StringIndexOutOfRangeError extends YaksokError {
    constructor(props: {
        tokens?: readonly Token[]
        resource: {
            index: number
            length: number
            target: StringValue
        }
    }) {
        super(props)

        const targetText = props.resource.target.toPrint()
        this.message = `${targetText}에서 ${props.resource.index}번째 글자를 가져올 수 없어요. ${targetText}의 길이는 ${props.resource.length}이에요.`
    }
}

export class NotEnumerableValueForListLoopError extends YaksokError {
    constructor(props: {
        tokens: readonly Token[]
        resource: {
            value: ValueType
        }
    }) {
        super(props)
        this.message = `${valueTypeToText(
            props.resource.value,
        )}는 목록 반복문에서 사용할 수 없어요. 목록 반복문에서는 목록을 사용해야 해요.`
    }
}
export class ListIndexMustBeGreaterOrEqualThan0Error extends YaksokError {
    constructor(props: {
        position?: Position

        resource: {
            index: number
        }
    }) {
        super(props)
        this.message = `목록의 인덱스는 0보다 크거나 같아야 해요. ${props.resource.index}는 그렇지 않아요.`
    }
}

export class RangeEndMustBeNumberError extends YaksokError {
    constructor(props: {
        tokens?: readonly Token[]
        resource: {
            end: ValueType
        }
    }) {
        super(props)
        this.message = `범위의 끝은 숫자여야 해요. ${valueTypeToText(
            props.resource.end,
        )}는 숫자가 아니에요.`
    }
}

export class RangeStartMustBeLessThanEndError extends YaksokError {
    constructor(props: {
        position?: Position

        resource: {
            start: number
            end: number
        }
    }) {
        super(props)
        this.message = `범위의 시작은 끝보다 작아야 해요. ${props.resource.start}는 ${props.resource.end}보다 크거나 같아요.`
    }
}

export class LinearIndexNotInteger extends YaksokError {
    constructor(props: {
        tokens?: readonly Token[]
        resource: {
            index: string | number
            targetType?: 'list' | 'string'
        }
    }) {
        super(props)
        this.message = `${props.resource.targetType === 'list' ? '목록' : '문자'}의 인덱스는 정수여야 해요. ${props.resource.index}는 정수가 아니에요.`
    }
}

export class RangeStartMustBeNumberError extends YaksokError {
    constructor(props: {
        tokens?: readonly Token[]
        resource: {
            start: ValueType
        }
    }) {
        super(props)
        this.message = `범위의 시작은 숫자여야 해요. ${valueTypeToText(
            props.resource.start,
        )}는 숫자가 아니에요.`
    }
}

export class TupleNotMutableError extends YaksokError {
    constructor(props: {
        tokens?: readonly Token[]
        resource?: Record<string, unknown>
    }) {
        super(props)
        this.message = `튜플은 한 번 만들면 값을 바꿀 수 없어요.`
    }
}

export class TargetIsNotIndexedValueError extends YaksokError {
    constructor(props: {
        tokens: readonly Token[]
        resource: {
            target: Evaluable
        }
    }) {
        super(props)
        this.message = `${evaluableToText(
            props.resource.target,
        )}는 인덱스로 값을 가져올 수 없어요.`
    }
}
