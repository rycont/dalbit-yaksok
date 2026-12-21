import { Token, Scope, YaksokError, Statement } from '@dalbit-yaksok/core'
import { ContinueSignal } from './signal'

export class Continue implements Statement {
    static friendlyName = '다음 반복'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        public tokens: readonly Token[],
    ) {}

    execute(): Promise<never> {
        throw new ContinueSignal(this.tokens)
    }

    validate(): YaksokError[] {
        return []
    }
}
