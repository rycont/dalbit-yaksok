import {
    createLineFetcher,
    Evaluable,
    Evaluator,
    FileForRunNotExistError,
    hasReferenceSlot,
    IncompleteEvaluable,
    isMentionable,
    isModuleSlot,
    Mention,
    Mentionable,
    parseValue,
    RDFactory,
    ReferenceSlot,
    RunFrame,
    Scope,
    Slot,
    SlotKey,
    Statement,
    StatementCaller,
    Token,
    TokenLine,
    TOKEN_TYPE,
    YaksokError,
} from '@dalbit-yaksok/core'
import { StartingTokenParser } from '../rule'

// '@파일이름' 멘션을 파싱한다. 모듈은 전역 스코프에 등록된 모듈 슬롯으로
// 찾고, 멘션 뒤의 코드는 모듈의 루트 스코프가 가진 선언과 호출한 쪽
// 스코프를 모두 볼 수 있는 합성 스코프에서 맞춘다. 인자가 호출한 쪽
// 스코프에서 평가되어야 하기 때문이다.
export const mentionStarter: StartingTokenParser = {
    tokenType: TOKEN_TYPE.MENTION,
    *parse(tokens, scope) {
        const mentionToken = tokens[0]

        // 다른 이름 슬롯과 같이 패턴 기반으로 찾는다. 모듈 슬롯의 패턴은
        // '@파일이름' 하나짜리라 멘션 토큰 하나가 맞으면 전체 일치다.
        let slotKey: SlotKey | null = null
        let slot: Slot | undefined

        for (const [key, candidate] of scope.enumerateSlots()) {
            if (!candidate.pattern) {
                continue
            }

            const first = candidate.pattern[0]

            if (
                candidate.pattern.length === 1 &&
                first instanceof Set &&
                first.has(mentionToken.value)
            ) {
                slotKey = key
                slot = candidate
                break
            }
        }

        if (slotKey === null || !slot || !isModuleSlot(slot)) {
            const instance = new UnknownMentionTarget([mentionToken])

            instance.parsingErrors = [
                new FileForRunNotExistError({
                    resource: {
                        fileName: mentionToken.value.slice(1),
                        files: Object.keys(scope.session.files),
                    },
                    scope,
                    node: instance,
                }),
            ]

            yield [instance, tokens.slice(1)]
            return
        }

        const rest = tokens.slice(1)

        if (rest.length === 0) {
            return
        }

        const moduleScope = slot.moduleScope

        const mergedScope = new Scope({ parent: scope })
        mergedScope.slots = new Map(moduleScope.slots)

        // 정적 부분만으로 이뤄진 호출 머리(들여쓰기 블록으로 인자를 받는
        // 호출)이면 문장 수준 연결을 먼저 내보낸다. 값으로도 읽히는 같은
        // 토큰보다 블록 호출이 우선한다.
        if (matchesBlockCallHead(rest, moduleScope)) {
            yield [
                new StatementCaller(
                    scope,
                    createMentionedStatementFactory(
                        moduleScope,
                        mergedScope,
                        slotKey,
                    ),
                    tokens,
                ),
                [],
            ]
        }

        for (const [node, leftTokens] of parseValue(rest, mergedScope)) {
            yield [
                new Mention(
                    mentionToken.value.slice(1),
                    node,
                    slotKey,
                    tokens.slice(0, tokens.length - leftTokens.length),
                ),
                leftTokens,
            ]
        }
    },
}

// 모듈 스코프의 callable 슬롯 가운데 마지막 인자 부분을 제외한 정적 머리가
// rest 토큰과 정확히 맞는 것이 있는지 본다. 슬롯 패턴의 모양(Slot 계약)만
// 사용하므로 함수 확장의 내부 규칙에는 의존하지 않는다.
function matchesBlockCallHead(rest: Token[], moduleScope: Scope): boolean {
    for (const current of moduleScope.enumerateParent()) {
        for (const slot of current.slots.values()) {
            const pattern = slot.pattern

            if (!pattern) {
                continue
            }

            // 몸통 블록을 갖는다고 표시된 슬롯(이벤트 구독 등)은 패턴 전체가
            // 호출 머리다. 한 단어짜리 머리도 허용하되, 그 때는 멘션 뒤가
            // 정확히 한 토큰이어야 일반 값 멘션과 겹치지 않는다. 첫 정적
            // 부분이 맞는지만 보고, 실제 판별은 모듈 스코프의 문장 규칙을
            // 다시 돌리는 쪽에 맡긴다.
            if (slot.blockCall) {
                const firstPart = pattern[0]

                if (
                    firstPart instanceof Set &&
                    rest[0] &&
                    rest[0].type === TOKEN_TYPE.IDENTIFIER &&
                    firstPart.has(rest[0].value) &&
                    (pattern.length > 1 || rest.length === 1)
                ) {
                    return true
                }

                continue
            }

            if (pattern.length < 2) {
                continue
            }

            if (pattern[pattern.length - 1] instanceof Set) {
                continue
            }

            const head = pattern.slice(0, -1)

            if (head.length !== rest.length) {
                continue
            }

            if (head.some((part) => !(part instanceof Set))) {
                continue
            }

            const matched = head.every(
                (part, index) =>
                    rest[index].type === TOKEN_TYPE.IDENTIFIER &&
                    (part as Set<string>).has(rest[index].value),
            )

            if (matched) {
                return true
            }
        }
    }

    return false
}

// 멘션 토큰을 떼어낸 첫 줄과 그 뒤 줄들을 모듈 스코프의 문장 규칙에 맞춘다.
// 들여쓰기 블록으로 인자를 받는 호출이 여기서 실제 블록을 소비한다.
function createMentionedStatementFactory(
    moduleScope: Scope,
    mergedScope: Scope,
    slotKey: SlotKey,
): RDFactory {
    return (code, parse, _scope) => {
        const firstLine = code.look

        const mentionSlicedLine: TokenLine = {
            level: firstLine.level,
            rawRange: firstLine.rawRange,
            validTokens: firstLine.validTokens.slice(1),
        }

        const lines = [mentionSlicedLine].concat(
            code.lines.slice(code.currentIndex + 1),
        )

        const lineFetcher = createLineFetcher(lines as [TokenLine])

        const rdRules = moduleScope
            .getRuleListStack()
            .flatMap((ruleList) => ruleList.rd)

        for (const rule of rdRules) {
            const result = rule.factory(lineFetcher, parse, mergedScope)

            if (!result) {
                continue
            }

            // 잘라낸 줄 배열 기준의 소비 위치를 원래 줄 배열 기준으로 옮긴다.
            const consumed = createLineFetcher(
                code.lines,
                code.currentIndex + result.consumed.currentIndex,
            )

            return {
                instance: wrapWithModuleFrame(
                    result.instance,
                    mergedScope,
                    slotKey,
                ),
                consumed,
                scope: result.scope,
            }
        }

        const incomplete = new IncompleteEvaluable([], firstLine.validTokens)

        return {
            instance: new Evaluator(
                mergedScope,
                incomplete,
                firstLine.validTokens,
            ),
            consumed: createLineFetcher(code.lines, code.currentIndex + 1),
        }
    }
}

// 모듈 안 문장이 호출한 쪽 실행 프레임에서 모듈의 선언을 참조할 수 있게,
// 참조하는 값을 모듈의 루트 프레임에서 가져와 담은 자식 프레임에서 실행한다.
function wrapWithModuleFrame(
    statement: Statement,
    mergedScope: Scope,
    slotKey: SlotKey,
): Statement {
    return {
        scope: statement.scope,
        tokens: statement.tokens,
        parsingErrors: statement.parsingErrors,
        validate: statement.validate.bind(statement),
        async execute(runFrame: RunFrame) {
            if (!hasReferenceSlot(statement)) {
                return statement.execute(runFrame)
            }

            const moduleValue = runFrame.get(slotKey)

            if (!isMentionable(moduleValue)) {
                throw new Error(
                    '모듈 슬롯의 값이 멘션할 수 있는 값이 아닙니다.',
                )
            }

            const moduleFrame = moduleValue[Mentionable].frame

            const childFrame = runFrame.createChild(mergedScope)
            childFrame.set(
                statement[ReferenceSlot],
                moduleFrame.get(statement[ReferenceSlot]),
            )

            return statement.execute(childFrame)
        },
    }
}

// 멘션한 모듈을 찾지 못했을 때 그 자리에 놓이는 노드다. 검증 시 오류를
// 그대로 내보내고, 다른 후보와 함께 부분 후보로 모일 수 있게 파싱 오류도
// 가진다.
class UnknownMentionTarget extends Evaluable {
    constructor(public override tokens: Token[]) {
        super()
    }

    override validate(): YaksokError[] {
        return this.parsingErrors
    }

    override execute(): Promise<never> {
        throw this.parsingErrors[0]
    }
}
