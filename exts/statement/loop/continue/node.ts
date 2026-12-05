import {
    Token,
    Scope,
    YaksokError,
    Statement,
    StatementCapability,
    StatementObject,
} from '@dalbit-yaksok/core'
import { ContinueSignal } from './signal'

export class Continue implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: () => this.execute(),
        }
    }
    static friendlyName = '다음 반복'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        public tokens: Token[],
    ) {}

    execute(): Promise<never> {
        throw new ContinueSignal(this.tokens)
    }

    validate(): YaksokError[] {
        return []
    }
}
