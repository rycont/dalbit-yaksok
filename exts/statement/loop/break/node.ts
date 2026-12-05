import {
    Scope,
    Statement,
    StatementCapability,
    StatementObject,
    Token,
    YaksokError,
} from '@dalbit-yaksok/core'
import { BreakSignal } from './signal'

export class Break implements StatementObject {
    get [Statement](): StatementCapability {
        return {
            execute: () => this.execute(),
        }
    }
    static friendlyName = '그만'
    public parsingErrors: YaksokError[] = []

    constructor(
        public scope: Scope,
        public tokens: Token[],
    ) {}

    execute(): Promise<never> {
        throw new BreakSignal(this.tokens)
    }

    validate(): YaksokError[] {
        return []
    }
}
