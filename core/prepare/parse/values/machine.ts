import { ChainShapeBase, Matcher } from '@dalbit-yaksok/pattern'
import { Token } from '../../tokenize/token'
import { NestedValueParser, ValueParseResult } from './rule'
import { Evaluable, YaksokError } from '../../../mod'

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
    errors: YaksokError[]
    stageKey?: string
    nextStage: StageRef
    tokens: readonly Token[]
    record?: ValueRecord | TokenRecord
}

interface Stage {
    recordGroup?: string
    isFallback?: boolean
    run: (props: {
        records: (ValueRecord | TokenRecord)[]
        context: {
            parse(): ValueParseResult
        }
        move: (props: {
            stage: string | StageRef
            tokens: readonly Token[]
            errors?: YaksokError[]
            recordGroup?: string | false
            recordValue?: Evaluable
        }) => Movement
        tokens: readonly Token[]
    }) => Generator<Movement>
}

export const p = {
    target(
        next: string,
        config: {
            record?: string
        } = {},
    ): Stage {
        return {
            run: function* ({ move, tokens }) {
                yield move({
                    stage: next,
                    tokens: tokens.slice(1),
                    recordGroup: config.record,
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
                if (tokens.length === 0) {
                    return
                }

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
    fallback(
        failure: (record: (ValueRecord | TokenRecord)[]) => YaksokError,
    ): Stage {
        return {
            isFallback: true,
            run: function* ({ records, move }) {
                const errorInstance = failure(records)

                yield move({
                    stage: TERMINATE,
                    tokens: [],
                    errors: [errorInstance],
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
    tokens: readonly Token[],
    records: (ValueRecord | TokenRecord)[],
    parse: NestedValueParser,
): Generator<{
    records: (ValueRecord | TokenRecord)[]
    rest: readonly Token[]
    errors: YaksokError[]
}> {
    if (stage === TERMINATE) {
        yield {
            records: [],
            rest: tokens,
            errors: [],
        }
        return
    }

    const movements = stage.run({
        records,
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
                errors: props.errors || [],
            }
        },
    })

    let hasYielded = false

    for (const movement of movements) {
        const nextStage = movement.nextStage

        const isFallback = typeof nextStage !== 'symbol' && nextStage.isFallback
        if (hasYielded && isFallback) {
            continue
        }

        const visitPaths = visit(
            machine,
            movement.stageKey,
            nextStage,
            movement.tokens,
            movement.record ? records.concat(movement.record) : records,
            parse,
        )

        for (const visitPath of visitPaths) {
            yield {
                records: movement.record
                    ? visitPath.records.concat(movement.record)
                    : visitPath.records,
                rest: visitPath.rest,
                errors: visitPath.errors.concat(movement.errors),
            }

            hasYielded = true
        }
    }
}

export function createParserMachine(initialStage: string, machine: Machine) {
    return function* (tokens: readonly Token[], parse: NestedValueParser) {
        const visitPaths = visit(
            machine,
            initialStage,
            machine[initialStage],
            tokens,
            [],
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
                    errors: path.errors,
                }
            } else {
                yield {
                    errors: path.errors,
                    rest: path.rest,
                    records: recordMap,
                    consumed: tokens.slice(0, tokens.indexOf(path.rest[0])),
                }
            }
        }
    }
}
