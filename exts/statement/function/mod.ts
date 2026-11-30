import {
    AlreadyDefinedFunctionError,
    Buildable,
    CapabilityType,
    MissingStatementBody,
    Node,
    Scope,
    TOKEN_TYPE,
    UnexpectedTokenError,
} from '@dalbit-yaksok/core'
import type { Extension, Token, RDRule } from '@dalbit-yaksok/core'

import { j } from '@dalbit-yaksok/pattern'
import { extractSignature } from './extract-signature.ts'
import { FunctionDeclareHeader } from './node/header.ts'
import { createCallingRules } from './calling-rule/create.ts'
import { createInvokingArgumentsFactory } from './calling-rule/pattern.ts'
import { functionValueCapability } from './calling-rule/value.ts'
import { FunctionInvoke } from './node/invoke.ts'
import { FunctionPartType } from './type.ts'
import { DeclareEvent, DeclareFFI, DeclareFunction } from './node/declare.ts'
import { createEventSubscriptionRules } from './calling-rule/event.ts'
import { ReturnStatement } from './node/return.ts'
import {
    createCallbackFunctionSlot,
    createFunctionSlot,
    createParameterSlot,
} from './slot.ts'
import { attachReferenceBuilder } from '../variable/slot.ts'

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
            약속Pattern.func(약속Pattern.id, line.validTokens) ||
            이벤트Pattern.func(이벤트Pattern.id, line.validTokens)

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

        const subscope = new Scope({
            parent: scope,
        })

        const parameterSlots = new Map(
            header.signature.parameterScheme.map((p) => {
                const slot = createParameterSlot(p.name)
                const key = subscope.addSlot(slot)
                attachReferenceBuilder(slot, subscope, key, p.name)

                return [p, key]
            }),
        )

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

        runnableSlot.pattern = signatureResult.signature.headerParts.map(
            (part) => {
                if (part.type === FunctionPartType.static) {
                    return new Set(
                        part.names
                            .filter((t) => t.type === TOKEN_TYPE.IDENTIFIER)
                            .map((t) => t.value),
                    )
                }

                return parameterSlots.get(part.params[0])!
            },
        )

        runnableSlot.invoke = (callScope, matchedNodes, tokens) => {
            const invokingArgumentsFactory = createInvokingArgumentsFactory(
                callScope,
                signatureResult.signature,
                parameterSlots,
            )

            return new FunctionInvoke(
                callScope,
                slotKey,
                invokingArgumentsFactory(matchedNodes),
                tokens,
            )
        }

        // 슬롯 탐색기가 패턴을 맞추면 이 빌더가 호출 노드를 만든다.
        // 인자 자리에는 맞춰진 값이 들어오고, 정적 이름 자리는 팩토리가
        // 읽지 않으므로 빈 더미로 채운다. 스코프와 키는 등록 시점의 클로저가
        // 담고, 소비된 토큰은 탐색기가 만든 뒤 노드에 채운다.
        runnableSlot[Buildable] = (valueMap) => {
            const matchedNodes = runnableSlot.pattern!.map((unit) =>
                typeof unit === 'symbol'
                    ? (valueMap?.get(unit) as Node)
                    : ({ tokens: [] } as unknown as Node),
            )

            return runnableSlot.invoke!(scope, matchedNodes, [])
        }

        const callingRules = createCallingRules(
            signatureResult.signature,
            scope,
            slotKey,
            parameterSlots,
        )

        if (testResult.type === '약속') {
            const [bodyTokens, bodyConsumed] = headerConsumed.block.consume()
            scope.addRuleList(callingRules)

            const body = parse.statement(bodyTokens, subscope)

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
            )

            instance.parsingErrors = header.validate()

            if (bodyToken?.type !== TOKEN_TYPE.FFI_BODY) {
                const error = new MissingStatementBody('번역')
                error.tokens = line.validTokens
                instance.parsingErrors = instance.parsingErrors.concat(error)
            }

            scope.addRuleList(callingRules)

            return {
                instance,
                consumed: ffiConsumed,
            }
        } else if (testResult.type === '이벤트') {
            // 이벤트 슬롯의 호출은 구독 몸통(들여쓰기 블록)을 갖는 문장 수준
            // 호출이다. 멘션 뒤 블록 호출 머리 판별에 쓰인다.
            runnableSlot.blockCall = true

            const callbackSlot = createCallbackFunctionSlot()
            const callbackSlotKey = subscope.addSlot(callbackSlot)

            const eventSubscriptionRule = createEventSubscriptionRules(
                signatureResult.signature,
                slotKey,
                scope,
                parameterSlots,
                callbackSlotKey,
            )

            scope.addRuleList(eventSubscriptionRule)

            const instance = new DeclareEvent(
                scope,
                testResult.id,
                slotKey,
                callbackSlotKey,
                line.validTokens,
            )

            instance.parsingErrors = header.validate()

            return {
                instance,
                consumed: headerConsumed,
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
        [CapabilityType.Value]: functionValueCapability,
    },
}

export default functionStatement
