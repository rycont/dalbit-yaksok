import type { Position } from '@dalbit-yaksok/core'
import { j } from '@dalbit-yaksok/pattern'
import type { ChainShapeBase, Matcher } from '@dalbit-yaksok/pattern'

export enum TOKEN_TYPE {
    NUMBER = 'NUMBER',
    ASSIGNER = 'ASSIGNER',
    SINGLE_QUOTE = 'SINGLE_QUOTE',
    DOUBLE_QUOTE = 'DOUBLE_QUOTE',
    STATIC_STRING = 'STATIC_STRING',
    RAW_STRING = 'RAW_STRING',
    OPERATOR = 'OPERATOR',
    SPACE = 'SPACE',
    INDENT = 'INDENT',
    IDENTIFIER = 'IDENTIFIER',
    MENTION = 'MENTION',
    COMMA = 'COMMA',
    COLON = 'COLON',
    OPENING_PARENTHESIS = 'OPENING_PARENTHESIS',
    CLOSING_PARENTHESIS = 'CLOSING_PARENTHESIS',
    OPENING_BRACKET = 'OPENING_BRACKET',
    CLOSING_BRACKET = 'CLOSING_BRACKET',
    OPENING_BRACE = 'OPENING_BRACE',
    CLOSING_BRACE = 'CLOSING_BRACE',
    FFI_BODY = 'FFI_BODY',
    NEW_LINE = 'NEW_LINE',
    NEW_LINE_IN_SEQUENCE = 'NEW_LINE_IN_SEQUENCE',
    LINE_COMMENT = 'LINE_COMMENT',
    UNKNOWN = 'UNKNOWN',
    QUESTION_MARK = 'QUESTION_MARK',
}

export interface Token {
    type: TOKEN_TYPE
    value: string
    position: Position
}

export const TOKEN_TYPE_TO_TEXT: Record<TOKEN_TYPE, string> = {
    [TOKEN_TYPE.NUMBER]: '숫자',
    [TOKEN_TYPE.STATIC_STRING]: '문자',
    [TOKEN_TYPE.RAW_STRING]: '문자',
    [TOKEN_TYPE.SINGLE_QUOTE]: '작은 따옴표',
    [TOKEN_TYPE.DOUBLE_QUOTE]: '큰 따옴표',
    [TOKEN_TYPE.ASSIGNER]: '값 넣기',
    [TOKEN_TYPE.OPERATOR]: '연산자',
    [TOKEN_TYPE.SPACE]: '공백',
    [TOKEN_TYPE.INDENT]: '들여쓰기',
    [TOKEN_TYPE.IDENTIFIER]: '식별자',
    [TOKEN_TYPE.MENTION]: '멘션',
    [TOKEN_TYPE.COMMA]: '쉼표',
    [TOKEN_TYPE.COLON]: '쌍점',
    [TOKEN_TYPE.OPENING_PARENTHESIS]: '여는 괄호',
    [TOKEN_TYPE.CLOSING_PARENTHESIS]: '닫는 괄호',
    [TOKEN_TYPE.OPENING_BRACKET]: '여는 대괄호',
    [TOKEN_TYPE.CLOSING_BRACKET]: '닫는 대괄호',
    [TOKEN_TYPE.OPENING_BRACE]: '여는 중괄호',
    [TOKEN_TYPE.CLOSING_BRACE]: '닫는 중괄호',
    [TOKEN_TYPE.FFI_BODY]: '번역 코드',
    [TOKEN_TYPE.NEW_LINE]: '줄바꿈',
    [TOKEN_TYPE.LINE_COMMENT]: '주석',
    [TOKEN_TYPE.UNKNOWN]: '알 수 없음',
    [TOKEN_TYPE.QUESTION_MARK]: '물음표',
    [TOKEN_TYPE.NEW_LINE_IN_SEQUENCE]: '물바꿈',
}

export const t = new Proxy(
    {} as Record<TOKEN_TYPE, (...values: string[]) => Matcher<ChainShapeBase>>,
    {
        get(target, prop, receiver) {
            if (typeof prop === 'symbol') {
                return Reflect.get(target, prop, receiver)
            }

            if (prop === 'then') {
                return undefined
            }

            return (...values: string[]) => {
                return j
                    .type<Token>()
                    .field({
                        type: j.literal(prop),
                        ...(values.length > 0 ? { value: j.enum(values) } : {}),
                    })
                    .compile()
            }
        },
    },
)
