import { Token, YaksokError } from '@dalbit-yaksok/core'

export class CannotReturnOutsideFunctionError extends YaksokError {
    constructor(props: { tokens: readonly Token[] }) {
        super(props)
        this.message = `"약속 그만"은 약속 안에서만 사용할 수 있어요.`
    }
}
