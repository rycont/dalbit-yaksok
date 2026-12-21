import { GlobalRequester, MatchCondition } from './base.ts'
import { FieldCondition } from './field.ts'
import { InstanceCondition } from './instance.ts'
import { LiteralCondition } from './literal.ts'
import { SelectCondition } from './select.ts'
import { ListCondition } from './list.ts'
import { ExistCondition } from './exist.ts'
import { ChainShape, ChainShapeBase, UpdateShape } from '../common.ts'
import { SpaceCondition } from './space.ts'
import { EnumCondition } from './enum.ts'

export type Matcher<Shape extends ChainShapeBase> = {
    id: unknown
    meta: Shape['Meta']
    func: (
        arg1: unknown,
        input: unknown,
        selectJar?: unknown,
    ) => Shape['Select'] | false
}

export class Chain<const R, const Shape extends ChainShapeBase> {
    declare private readonly _: Shape['Input']

    constructor(
        private paths: MatchCondition[] = [],
        private metaContent: unknown = {},
        private defaultSelect: unknown = {},
    ) {}

    public static type<const T>() {
        return new Chain<T, ChainShapeBase<T, unknown, unknown>>()
    }

    public meta<M>(content: M) {
        return new Chain<
            R,
            UpdateShape<
                Shape,
                {
                    Meta: Shape['Meta'] & M
                }
            >
        >(
            this.paths,
            Object.assign({}, this.metaContent, content),
            this.defaultSelect,
        )
    }

    public injectSelect<T>(content: T) {
        return new Chain<
            R,
            UpdateShape<
                Shape,
                {
                    Select: Shape['Select'] & T
                }
            >
        >(
            this.paths,
            this.metaContent,
            Object.assign({}, this.defaultSelect, content),
        )
    }

    public static get [ExistCondition.methodName]() {
        return new Chain().exist
    }

    public get [ExistCondition.methodName]() {
        return ExistCondition.creater(this)
    }

    public static get [LiteralCondition.methodName]() {
        return new Chain().literal
    }

    public get [LiteralCondition.methodName]() {
        return LiteralCondition.creater(this)
    }

    public static get [FieldCondition.methodName]() {
        return new Chain().field
    }

    public get [FieldCondition.methodName]() {
        return FieldCondition.creater(this)
    }

    public static get [InstanceCondition.methodName]() {
        return new Chain().instance
    }

    public get [InstanceCondition.methodName]() {
        return InstanceCondition.creater(this)
    }

    public static get [SelectCondition.methodName]() {
        return new Chain().select
    }

    public get [SelectCondition.methodName]() {
        return SelectCondition.creater(this)
    }

    public static get [ListCondition.methodName]() {
        return new Chain().list
    }

    public get [ListCondition.methodName]() {
        return ListCondition.creater(this)
    }

    public static get [SpaceCondition.methodName](): <
        const ParentType,
        const InputShape extends ParentType,
    >() => Chain<ParentType, ChainShapeBase<InputShape[], unknown, unknown>> {
        return new Chain().space
    }

    public get [SpaceCondition.methodName]() {
        return SpaceCondition.creater(this)
    }

    public static get [EnumCondition.methodName](): <
        const ParentType,
        const Options extends string[],
    >(
        options: Options,
    ) => Chain<
        ParentType,
        UpdateShape<
            ChainShapeBase<unknown, unknown, unknown>,
            {
                Input: Options[number]
            }
        >
    > {
        return new Chain().enum
    }

    public get [EnumCondition.methodName](): <
        const ParentType,
        const Options extends string[],
    >(
        options: Options,
    ) => Chain<
        ParentType,
        UpdateShape<
            ChainShape<this>,
            {
                Input: Options[number]
            }
        >
    > {
        return EnumCondition.creater(this)
    }

    public pipe<const R, const NewShape extends ChainShapeBase>(
        c: MatchCondition,
        m?: unknown,
    ): Chain<R, NewShape> {
        return new Chain<R, NewShape>(
            this.paths.concat(c),
            Object.assign({}, this.metaContent, m),
            this.defaultSelect,
        )
    }

    public buildField(accessor: string, requester: GlobalRequester): string {
        return this.paths
            .map((m) => m.createStatement(accessor, requester))
            .join('\n')
    }

    private callerCache: ReturnType<(typeof this)['compile']> | null = null

    public compile(): Matcher<Shape> {
        if (this.callerCache) {
            return this.callerCache
        }

        const inputName = '$input'
        const selectJarName = '$select'
        const selectJarContent = JSON.stringify(this.defaultSelect)
        const argArrayName = '$a'

        const args = new Map<string, unknown>()
        let variableCounter = 0

        const requester: GlobalRequester = {
            newArg: (value: unknown) => {
                const name = `${argArrayName}[${args.size}]`
                args.set(name, value)

                return name
            },
            newVar: (annotation?: string) => {
                return `$v_${annotation + '_' || ''}${variableCounter++}`
            },
            selectJar: () => {
                return selectJarName
            },
        }

        const body = `${this.buildField(inputName, requester)}\nreturn ${selectJarName}`

        let func = Chain.functionObjectCache.get(body)

        if (!func) {
            // oxlint-disable-next-line typescript/no-implied-eval
            func = new Function(
                argArrayName,
                inputName,
                `${selectJarName} = ${selectJarContent}`,
                body,
            )

            Chain.functionObjectCache.set(body, func)
        }

        const builtCaller = {
            id: args.values().toArray(),
            func,
            meta: this.metaContent,
        } as ReturnType<(typeof this)['compile']>

        this.callerCache = builtCaller
        return builtCaller
    }

    private static functionObjectCache = new Map<string, Function>()
}
