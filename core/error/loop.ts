import {
    Token,
    ValueType,
    valueTypeToText,
    YaksokError,
} from '@dalbit-yaksok/core'

export class BreakNotInLoopError extends YaksokError {
    constructor(props: { tokens: readonly Token[]; resource?: unknown }) {
        super(props)
        this.message = `"반복 그만"은 반복문 안에서만 사용할 수 있어요.`
    }
}

export class ContinueNotInLoopError extends YaksokError {
    constructor(props: { tokens: readonly Token[]; resource?: unknown }) {
        super(props)
        this.message = `"다음 반복"은 반복문 안에서만 사용할 수 있어요.`
    }
}

export class LoopCountIsNotNumberError extends YaksokError {
    constructor(props: { tokens: readonly Token[]; value: ValueType }) {
        super(props)
        this.message = `반복 횟수는 숫자여야 해요. ${valueTypeToText(
            props.value,
        )}는 숫자가 아니에요.`
    }
}

export class LoopWithoutBodyError extends YaksokError {
    constructor(props: { tokens: readonly Token[] }) {
        super(props)
        this.message = `반복문에 실행할 내용이 없어요.`
    }
}
