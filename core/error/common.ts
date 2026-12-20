import {
    CodeFile,
    Scope,
    EvaluableObject,
    Expression,
    Node,
    Operator,
    type Token,
    TOKEN_TYPE_TO_TEXT,
    Position,
    bold,
    blue,
    dim,
    ValueType,
    StatementObject,
} from '@dalbit-yaksok/core'

export class YaksokError<T = unknown> extends Error {
    position?: Position
    tokens?: Token[]
    resource: T
    codeFile?: CodeFile
    child?: YaksokError
    scope?: Scope
    node?: Node
    statement?: StatementObject

    constructor(props: {
        node?: Node
        scope?: Scope
        position?: Position
        tokens?: Token[]
    })
    constructor(props: { statement: StatementObject })
    constructor(props: {
        node?: Node
        scope?: Scope
        position?: Position
        resource: T
        tokens?: Token[]
    })
    constructor(props: {
        node?: Node
        scope?: Scope
        position?: Position
        resource?: T
        tokens?: Token[]
        statement?: StatementObject
    }) {
        super()

        this.position = props.position
        this.resource = (props.resource ?? null) as T
        this.scope = props.scope
        this.node = props.node
        this.statement = props.statement

        this.tokens =
            props.tokens || props.node?.tokens || props.statement?.tokens
    }
}

export function evaluableToText(evaluable: EvaluableObject) {
    let text = (evaluable.constructor as typeof Node).friendlyName

    try {
        text = bold(blue(evaluable.toPrint())) + dim(`(${text})`)
    } catch {
        // If toPrint() is not implemented, ignore
    }

    return text
}

export function valueTypeToText(valueType: ValueType) {
    return (
        bold(blue(valueType.toPrint())) +
        dim(`(${(valueType.constructor as typeof ValueType).friendlyName})`)
    )
}

export function operatorToText(operator: Operator) {
    let text = (operator.constructor as typeof Operator).friendlyName

    const toPrint = operator.toPrint()
    if (toPrint !== 'unknown') text = blue(bold(toPrint)) + dim(`(${text})`)

    return text
}

export function tokenToText(token: Token) {
    const type = TOKEN_TYPE_TO_TEXT[token.type]
    const text = token.value.replace('\n', dim('줄바꿈'))
    return `${blue(bold(`'${text}'`))}${dim(`(${type})`)}`
}

export function expressionToText(node: Expression) {
    return `${bold(blue(node.toPrint()))}${dim(
        `(${(node.constructor as typeof Expression).friendlyName})`,
    )}`
}
