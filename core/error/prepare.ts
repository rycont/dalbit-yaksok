import {
    CodeFile,
    Node,
    Scope,
    blue,
    bold,
    dim,
    type Position,
    type Token,
} from '@dalbit-yaksok/core'

import { YaksokError } from './common.ts'

export class NonAtomicOperandError extends YaksokError {
    readonly resolution = 'consider-another'

    constructor(tokens: Token[]) {
        super({ tokens })
        this.message = '이 값의 범위를 명확히 하려면 괄호로 묶어 주세요.'
    }
}

export class AmbiguousExpressionError extends YaksokError {
    constructor(scope: Scope, tokens: Token[]) {
        super({ scope, tokens })
        this.message =
            '이 식을 여러 방식으로 읽을 수 있어요. 괄호로 범위를 명확히 해 주세요.'
    }
}

export class CannotParseError extends YaksokError {
    constructor(props: { tokens: Token[]; scope: Scope }) {
        super(props)

        this.message = `${
            '"' + bold(props.tokens.map((t) => t.value).join('')) + '"'
        }는 실행할 수 있는 코드가 아니에요.`
    }
}

export class ExpectedPatternTokenError extends YaksokError {
    constructor(
        prefix: Token[],
        expected: string[],
        actual: Token | undefined,
        position: Position,
    ) {
        super({ position, tokens: actual ? [actual] : [] })
        const words = expected.map((word) => `'${word}'`)
        const alternatives =
            words.length > 1
                ? `${words.slice(0, -1).join(', ')} 또는 ${words.at(-1)}`
                : words[0]
        this.message = `'${prefix.map((token) => token.value).join(' ')}' 다음에는 ${alternatives}가 와야 해요.`
    }
}

export class IndentIsNotMultipleOf4Error extends YaksokError {
    constructor(props: {
        tokens: Token[]
        scope?: Scope
        resource: {
            width: number
        }
    }) {
        super(props)
        this.message = `들여쓰기는 4의 배수여야 해요. ${props.resource.width}는 4의 배수가 아니에요.`
    }
}

export class IndentLevelMismatchError extends YaksokError {
    constructor(props: {
        scope?: Scope
        tokens?: Token[]
        resource: {
            expected?: number
        }
    }) {
        super(props)
        this.message = `들여쓰기가 잘못되었어요.`

        if (props.resource.expected === 0) {
            this.message += ` 여기선 들여쓰기를 할 필요가 없어요.`
        } else if (props.resource.expected !== undefined) {
            this.message += ` 여기서는 ${bold(
                props.resource.expected * 4 + '칸',
            )}${dim(`(또는 탭 ${props.resource.expected}번)`)} 띄어써야 해요.`
        }
    }
}

interface UnexpectedCharErrorResource {
    char: string
    parts: string
}

export class UnexpectedCharError extends YaksokError<UnexpectedCharErrorResource> {
    constructor(props: {
        resource: UnexpectedCharErrorResource
        scope: Scope
        node: Node
    }) {
        super(props)
        this.message = `${bold(blue(props.resource.char))}는 ${props.resource.parts}에 사용할 수 없어요.`
    }
}

export class BrokenBracketError extends YaksokError<{
    message: string
}> {
    constructor(props: {
        scope?: Scope
        node?: Node
        tokens?: Token[]
        resource: { message: string }
    }) {
        super(props || {})
    }

    override get message(): string {
        return this.resource.message
    }
}

export class UnexpectedEndOfCodeError extends YaksokError {
    constructor(props: {
        resource?: {
            expected?: string
        }
        position?: Position
    }) {
        super(props)
        if (props.resource?.expected) {
            this.message = `${bold(
                `"${props.resource.expected}"`,
            )}가 나와야 했지만 코드가 끝났어요.`
        } else {
            this.message = `코드가 완성되지 않고 끝났어요.`
        }
    }
}

export class UnparsableStatementError extends YaksokError {
    constructor(props: { tokens: Token[]; scope?: Scope }) {
        super(props)
        this.message = `${blue(bold(props.tokens.map((t) => t.value).join('')))}는 구문으로 해석할 수 없어요.`
    }
}

export class UnexpectedTokenError extends YaksokError<{
    parts: string
}> {
    constructor(props: {
        resource: {
            parts: string
            message?: string
        }
        tokens: Token[]
        position?: Position
        scope?: Scope
    }) {
        super(props)

        this.message = `${blue(bold(props.tokens.map((t) => t.value).join('')))}은 ${bold(
            props.resource.parts,
        )}에 사용할 수 없어요.${props.resource.message ? ' ' + props.resource.message : ''}`
    }
}

export class FileForRunNotExistError extends YaksokError<{
    fileName: string
}> {
    constructor(props: {
        resource: {
            fileName: string
            files: string[]
        }
        scope: Scope
        node: Node
    }) {
        super(props)
        {
            this.message = `실행하려는 파일 ${blue(
                `"${props.resource.fileName}"`,
            )}을(를) 찾을 수 없어요. ${
                props.resource.files.length > 0
                    ? `현재 사용 가능한 파일: ${dim(props.resource.files.join(', '))}`
                    : ''
            }`.trim()
        }
    }
}

export class FFIRuntimeNotFound extends YaksokError<{
    runtimeName: string
}> {
    constructor(props: {
        resource: { runtimeName: string }
        position?: Position
        tokens?: Token[]
        codeFile?: CodeFile
    }) {
        super(props)
        this.message = `번역${bold(
            '(' + props.resource.runtimeName + ')',
        )}을 처리할 수 있는 실행 환경이 없어요.`
    }
}

export class MultipleFFIRuntimeError extends YaksokError<{
    runtimeName: string
}> {
    constructor(props: {
        resource: { runtimeName: string }
        position?: Position
        tokens?: Token[]
        codeFile?: CodeFile
    }) {
        super(props)
        this.message = `번역${bold(
            '(' + props.resource.runtimeName + ')',
        )}을 처리할 수 있는 실행 환경이 여러 개 있어요. 실행 환경을 하나로 정해주세요.`
    }
}

export class AlreadyRegisteredModuleError extends YaksokError<{
    moduleName: string
}> {
    constructor(props: { resource: { moduleName: string } }) {
        super(props)
        this.message = `모듈 ${blue(
            `"${props.resource.moduleName}"`,
        )}은(는) 이미 등록되어 있어요.`
    }
}

export class MissingStatementBody extends YaksokError {
    constructor(part: string) {
        super({})

        this.message = `${part}에는 내용이 필요해요. 다음 줄에 띄어쓰기 네개로 들여쓰고 내용을 작성해주세요.`
    }
}

export class MissingEvaluable extends YaksokError {
    constructor(
        public part: string,
        public assist: string,
        public override tokens: Token[],
    ) {
        super({})
    }

    override get message() {
        return `${this.part} 비어있어요.${this.assist}`
    }
}
