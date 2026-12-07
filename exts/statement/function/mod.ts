import {
    AlreadyDefinedFunctionError,
    CapabilityType,
    ConstantReference,
    Identifier,
    MissingStatementBody,
    Scope,
    TOKEN_TYPE,
    TupleLiteral,
    UnexpectedTokenError,
    ValueWithParenthesis,
} from '@dalbit-yaksok/core'
import type { Extension, Token, RDRule, SlotKey } from '@dalbit-yaksok/core'

import { j } from '@dalbit-yaksok/pattern'
import { extractSignature } from './extract-signature.ts'
import { FunctionDeclareHeader } from './node/header.ts'
import { FunctionInvoke } from './node/invoke.ts'
import { FunctionPartType } from './type.ts'
import type { ParameterElement } from './type.ts'
import { DeclareEvent, DeclareFFI, DeclareFunction } from './node/declare.ts'
import { SubscribeEvent } from './node/event.ts'
import { ReturnStatement } from './node/return.ts'
import {
    createCallbackFunctionSlot,
    createFunctionSlot,
    createParameterSlot,
    PARAMETER_GROUP_SLOT_TYPE,
    type ParameterGroupSlot,
} from './slot.ts'
import { createBlockParameterRule } from './calling-rule/block.ts'
import { createBlockCallRule } from './calling-rule/block-call.ts'

export * from './error/no-static.ts'
export * from './error/missing-required.ts'
export * from './error/return-out-of-function.ts'
export * from './error/no-signature.ts'
export * from './error/required-parameter.ts'
export * from './error/too-many-arguments.ts'
export * from './node/invoke.ts'
export * from './node/event.ts'
export * from './node/declare.ts'

const 약속Pattern = j
    .type<Token[]>()
    .list([
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('약속').select('type'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.COMMA),
        }),
        j.type<Token>().space().select('signature'),
    ])
    .compile()

const 번역Pattern = j
    .type<Token[]>()
    .list([
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('번역').select('type'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.OPENING_PARENTHESIS),
        }),
        j.field({
            value: j.select('runtime').select('runtime'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.CLOSING_PARENTHESIS),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.COMMA),
        }),
        j.type<Token>().space().select('signature'),
    ])
    .compile()

const 이벤트Pattern = j
    .type<Token[]>()
    .list([
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('이벤트').select('type'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.OPENING_PARENTHESIS),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.select('id'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.CLOSING_PARENTHESIS),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.COMMA),
        }),
        j.type<Token>().space().select('signature'),
    ])
    .compile()

const functionGrammer: RDRule = {
    name: '약속(함수) 만들기',
    description: '설명이 여기 들어감',
    factory(code, parse, scope) {
        const [line, headerConsumed] = code.consume()

        const testResult =
            번역Pattern.func(번역Pattern.id, line.validTokens) ||
            이벤트Pattern.func(이벤트Pattern.id, line.validTokens) ||
            약속Pattern.func(약속Pattern.id, line.validTokens)

        if (!testResult) {
            return null
        }

        const signatureResult = extractSignature(testResult.signature)

        const header = new FunctionDeclareHeader(
            signatureResult.signature,
            line.validTokens,
            scope,
        )

        if (signatureResult.notParsableTokens.length) {
            header.injectError(
                new UnexpectedTokenError({
                    resource: {
                        parts: '약속 만들기',
                    },
                    tokens: signatureResult.notParsableTokens,
                }),
            )
        }

        const parameterScope = new Scope({
            parent: scope,
        })

        const { headerParts } = header.signature
        const lastPart = headerParts.at(-1)
        const namedCall =
            headerParts.length === 2 &&
            headerParts[0].type === FunctionPartType.static &&
            lastPart?.type === FunctionPartType.parameter
        const namedGroupCall =
            namedCall &&
            testResult.type === '약속' &&
            lastPart.params.length > 1
        const interleaved =
            lastPart?.type !== FunctionPartType.parameter ||
            headerParts.slice(0, -1).some(
                (part) => part.type === FunctionPartType.parameter,
            )
        const parameterSlots = new Map<ParameterElement, SlotKey>()
        const pattern = headerParts.map((part) => {
            if (part.type === FunctionPartType.static) {
                return new Set(
                    part.names
                        .filter((token) => token.type === TOKEN_TYPE.IDENTIFIER)
                        .map((token) => token.value),
                )
            }

            const destructured =
                testResult.type === '약속' &&
                part.params.length > 1 &&
                (namedGroupCall || interleaved)

            const members = part.params.map((parameter) => {
                const { name, optional } = parameter
                const key = parameterScope.addSlot(
                    createParameterSlot(name, optional),
                )
                if (!destructured || namedGroupCall) {
                    parameterSlots.set(parameter, key)
                }
                parameterScope.addBuilderPattern({
                    pattern: [new Set([name])],
                    build: (_args, tokens) =>
                        new Identifier(parameterScope, key, name, tokens),
                })
                return key
            })
            if (destructured) {
                const group: ParameterGroupSlot = {
                    type: PARAMETER_GROUP_SLOT_TYPE,
                    name: null,
                    members,
                }
                return parameterScope.addSlot(group)
            }
            return members[0]
        })

        const runnableSlot = createFunctionSlot(header.signature.functionName)
        const hasDuplicatedHeader = scope.slots
            .values()
            .some((s) => s.name === header.signature.functionName)

        if (hasDuplicatedHeader) {
            header.parsingErrors = header.parsingErrors.concat(
                new AlreadyDefinedFunctionError({
                    resource: {
                        name: header.signature.functionName,
                    },
                    scope,
                    tokens: header.tokens,
                }),
            )
        }

        const slotKey = scope.addSlot(runnableSlot)
        if (testResult.type === '이벤트') {
            const callbackKey = parameterScope.addSlot(
                createCallbackFunctionSlot(),
            )
            const instance = new DeclareEvent(
                scope,
                testResult.id,
                slotKey,
                callbackKey,
                line.validTokens,
            )
            instance.parsingErrors = header.validate()
            if (
                pattern.length > 0 &&
                pattern.every((part) => part !== undefined)
            ) {
                scope.statementRules = scope.statementRules.concat(
                        createBlockCallRule(
                            header.signature.functionName,
                            pattern,
                            (args, head, body, parse, callerScope) => {
                                const callback = parse.statement(
                                    body,
                                    new Scope({ parent: callerScope }),
                                )
                                return new SubscribeEvent(
                                    callerScope,
                                    slotKey,
                                    callbackKey,
                                    callback,
                                    args,
                                    head.validTokens.concat(callback.tokens),
                                )
                            },
                        ),
                )
            }
            return { instance, consumed: headerConsumed }
        }
        const parameters = Array.from(parameterSlots.values())

        const [names, groupKey] = pattern
        if (
            namedGroupCall &&
            names instanceof Set &&
            typeof groupKey === 'symbol'
        ) {
            scope.addBuilderPattern({
                pattern: [names, groupKey],
                build(args, tokens) {
                    const argument = args.get(groupKey)
                    if (
                        argument instanceof ValueWithParenthesis ||
                        (argument instanceof TupleLiteral &&
                            argument.subnode.length > lastPart.params.length)
                    ) {
                        return null
                    }
                    return new FunctionInvoke(scope, slotKey, args, tokens)
                },
            })
        }
        if (namedCall && names instanceof Set) {
            scope.addBuilderPattern({
                pattern: [names],
                build: (_args, tokens) =>
                    Object.assign(
                        new Identifier(
                            scope,
                            slotKey,
                            tokens[0]?.value ??
                                header.signature.functionName,
                            tokens,
                        ),
                        {
                            [ConstantReference]: {
                                parameterScope,
                                parameters,
                            },
                        },
                    ),
            })
        }
        if (
            (!namedCall || lastPart.params.length === 1) &&
            pattern.every((part) => part !== undefined)
        ) {
            scope.addBuilderPattern({
                pattern,
                build(args, tokens) {
                    return new FunctionInvoke(scope, slotKey, args, tokens)
                },
            })
        }

        const head = pattern.slice(0, -1)
        if (
            head.length > 0 &&
            head.every((part) => part instanceof Set) &&
            lastPart?.type === FunctionPartType.parameter &&
            lastPart.params.length > 0
        ) {
            scope.statementRules = scope.statementRules.concat(
                    createBlockParameterRule(
                        header.signature.functionName,
                        head,
                        parameterSlots,
                        slotKey,
                    ),
            )
        }

        if (testResult.type === '약속') {
            const [bodyTokens, bodyConsumed] = headerConsumed.block.consume()

            const localScope = new Scope({ parent: parameterScope })
            const body = parse.statement(bodyTokens, localScope)

            if (body.statements.length === 0) {
                body.tokens = line.validTokens
            }

            const instance =
                body.statements.length === 0
                    ? header
                    : new DeclareFunction(
                          scope,
                          slotKey,
                          body,
                          line.validTokens.concat(body.tokens),
                          parameterScope,
                          parameters,
                      )

            instance.parsingErrors = body.validate().concat(header.validate())

            return {
                instance,
                consumed: bodyConsumed,
            }
        } else if (testResult.type === '번역') {
            const [ffiBody, ffiConsumed] = headerConsumed.consume?.() || [
                undefined,
                headerConsumed,
            ]

            const bodyToken = ffiBody?.validTokens[0]

            const bodyText = bodyToken
                ? bodyToken.value.slice(
                      bodyToken.value.startsWith('***') ? 3 : 0,
                      bodyToken.value.endsWith('***') ? -3 : 0,
                  )
                : ''

            const instance = new DeclareFFI(
                scope,
                signatureResult.signature.functionName,
                slotKey,
                testResult.runtime,
                bodyText,
                line.validTokens.concat(ffiBody?.validTokens ?? []),
                parameterScope,
                parameters,
            )

            instance.parsingErrors = header.validate()

            if (bodyToken?.type !== TOKEN_TYPE.FFI_BODY) {
                const error = new MissingStatementBody('번역')
                error.tokens = line.validTokens
                instance.parsingErrors = instance.parsingErrors.concat(error)
            }

            return {
                instance,
                consumed: ffiConsumed,
            }
        }

        return null
    },
}

const returnPattern = j
    .type<Token[]>()
    .list([
        j.type<Token>().space().select('returnValueTokens'),
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('반환하기'),
        }),
    ])
    .compile()

const altReturnPattern = j
    .type<Token[]>()
    .list([
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('약속'),
        }),
        j.field({
            type: j.literal(TOKEN_TYPE.IDENTIFIER),
            value: j.literal('그만'),
        }),
    ])
    .compile()

const returnGrammer: RDRule = {
    name: '반환하기',
    description: '설명?',
    factory(code, parse, scope) {
        const [line, consumed] = code.consume()

        const testResult = returnPattern.func(
            returnPattern.id,
            line.validTokens,
        )

        if (testResult) {
            const node = parse.value(testResult.returnValueTokens)

            return {
                instance: new ReturnStatement(scope, line.validTokens, node),
                consumed,
            }
        }

        const altTestResult = altReturnPattern.func(
            altReturnPattern.id,
            line.validTokens,
        )

        if (altTestResult) {
            return {
                instance: new ReturnStatement(scope, line.validTokens),
                consumed,
            }
        }

        return null
    },
}

const functionStatement: Extension = {
    capabilties: {
        [CapabilityType.Statement]: [functionGrammer, returnGrammer],
    },
}

export default functionStatement
