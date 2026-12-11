import { ChainShapeBase, Matcher } from '@dalbit-yaksok/pattern'
import { Token } from '../../tokenize/token'
import { NestedValueParser, ValueParseResult } from './rule'
import { Evaluable } from '../../../mod'

const TERMINATE = Symbol('terminate')

type StageRef = Stage | typeof TERMINATE
type Machine = Record<string, StageRef>

interface ValueRecord {
    key: string
    value: Evaluable
    type: 'value'
}

interface TokenRecord {
    key: string
    value: Token
    type: 'token'
}

interface Movement {
    stageKey?: string
    nextStage: StageRef
    tokens: Token[]
    record?: ValueRecord | TokenRecord
}

interface Stage {
    recordGroup?: string
    run: (props: {
        context: {
            parse(): ValueParseResult
        }
        move: (props: {
            stage: string | StageRef
            tokens: Token[]
            recordGroup?: string | false
            recordValue?: Evaluable
        }) => Movement
        tokens: Token[]
    }) => Generator<Movement>
}

export const p = {
    target(next: string): Stage {
        return {
            run: function* ({ move, tokens }) {
                yield move({
                    stage: next,
                    tokens: tokens.slice(1),
                })
            },
        }
    },
    token(props: {
        pattern: Matcher<ChainShapeBase>
        target: string
        record?: string
    }): Stage {
        return {
            run: function* ({ move, tokens }) {
                const test = props.pattern.func(props.pattern.id, tokens[0])

                if (!test) {
                    return
                }

                yield move({
                    stage: props.target,
                    tokens: tokens.slice(1),
                    recordGroup: props.record ?? props.target,
                })
            },
        }
    },
    value(props: { record: string; terminate: Stage[] }): Stage {
        return {
            run: function* ({ context, move }) {
                for (const [node, rest] of context.parse()) {
                    for (const pattern of props.terminate) {
                        yield move({
                            stage: pattern,
                            tokens: rest,
                            recordValue: node,
                            recordGroup: props.record,
                        })
                    }
                }
            },
        }
    },
    match(matchPatterns: Stage[]): Stage {
        return {
            run: function* ({ move, tokens }) {
                for (const pattern of matchPatterns) {
                    yield move({
                        stage: pattern,
                        tokens,
                        recordGroup: false,
                    })
                }
            },
        }
    },
    terminate: TERMINATE as StageRef,
}

function* visit(
    machine: Machine,
    stageName: string | undefined,
    stage: StageRef,
    tokens: Token[],
    parse: NestedValueParser,
): Generator<{
    records: (ValueRecord | TokenRecord)[]
    rest: Token[]
}> {
    if (stage === TERMINATE) {
        yield {
            records: [],
            rest: tokens,
        }
        return
    }

    const movements = stage.run({
        context: {
            parse() {
                return parse(tokens)
            },
        },
        tokens: tokens,
        move(props) {
            const stageKey =
                typeof props.stage === 'string' ? props.stage : undefined

            const nextStage = stageKey
                ? machine[stageKey]
                : (props.stage as Stage)

            const recordKey = props.recordGroup ?? stageName

            const record = recordKey
                ? props.recordValue
                    ? ({
                          key: recordKey,
                          value: props.recordValue,
                          type: 'value',
                      } satisfies ValueRecord)
                    : ({
                          key: recordKey,
                          value: tokens[0],
                          type: 'token',
                      } satisfies TokenRecord)
                : undefined

            return {
                stageKey,
                nextStage,
                tokens: props.tokens,
                record,
            }
        },
    })

    for (const movement of movements) {
        const nextStage = movement.nextStage

        const visitPaths = visit(
            machine,
            movement.stageKey,
            nextStage,
            movement.tokens,
            parse,
        )

        for (const visitPath of visitPaths) {
            yield {
                records: movement.record
                    ? visitPath.records.concat(movement.record)
                    : visitPath.records,
                rest: visitPath.rest,
            }
        }
    }
}

export function createParserMachine(initialStage: string, machine: Machine) {
    return function* (tokens: Token[], parse: NestedValueParser) {
        const visitPaths = visit(
            machine,
            initialStage,
            machine[initialStage],
            tokens,
            parse,
        )

        for (const path of visitPaths) {
            const recordMap = new Map<string, (ValueRecord | TokenRecord)[]>()

            for (let i = path.records.length - 1; i >= 0; i--) {
                const record = path.records[i]
                const group = recordMap.get(record.key)

                if (group) {
                    group.push(record)
                } else {
                    recordMap.set(record.key, [record])
                }
            }

            if (path.rest.length === 0) {
                yield {
                    rest: path.rest,
                    records: recordMap,
                    consumed: tokens,
                }
            } else {
                yield {
                    rest: path.rest,
                    records: recordMap,
                    consumed: tokens.slice(0, tokens.indexOf(path.rest[0])),
                }
            }
        }
    }
}
