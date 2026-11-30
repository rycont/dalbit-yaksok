import {
    AlreadyRegisteredModuleError,
    CodeFile,
    ErrorInFFIExecution,
    FFIRuntimeNotFound,
    MultipleFFIRuntimeError,
    Scope,
    ValueType,
    YaksokError,
    PubSub,
    type Extension,
    type RuntimeContext,
    RunFrame,
    SlotKey,
    attachMentionBuilder,
    createModuleSlot,
    createRunFrame,
    createRuleList,
    ModuleObject,
} from '@dalbit-yaksok/core'
import { attachMentionBlockCall } from '../prepare/parse/values/rules/mention.ts'

import functionStatement from '@dalbit-yaksok/statement-function'
import variableStatement from '@dalbit-yaksok/statement-variable'
import conditionalStatement from '@dalbit-yaksok/statement-conditional'
import loopStatement from '@dalbit-yaksok/statement-loop'
import printStatement from '@dalbit-yaksok/statement-print'

const DEFAULT_EXTS: Extension[] = [
    functionStatement,
    variableStatement,
    conditionalStatement,
    loopStatement,
    printStatement,
]

const THREAD_YIELD_INTERVAL = 300

export class YaksokSession {
    public id: string = crypto.randomUUID()

    public stdout: (message: string) => void
    public stderr: (message: string, error: YaksokError) => void

    public extensions: Extension[] = [...DEFAULT_EXTS]
    public baseFrame: RunFrame | null = null

    // 모든 파일의 공통 부모가 되는 전역 환경이다. 실행이 끝난 파일은
    // '@파일이름' 모듈 슬롯으로 여기 등록된다.
    public globalScope: Scope
    public globalFrame: RunFrame

    public files: Record<string, CodeFile> = {}
    public runtimeContext: RuntimeContext | null = null

    private tickCounter = 0

    public eventCreation: PubSub<{
        [key: string]: (
            args: Map<string, ValueType>,
            callback: () => Promise<void>,
            terminate: () => void,
            frame: RunFrame,
        ) => void
    }> = new PubSub()

    public aliveListeners: Promise<void>[] = []

    constructor({
        stderr = (message: string) => {
            console.error(message)
        },
        stdout = console.log,
    }: Partial<{
        stdout: YaksokSession['stdout']
        stderr: YaksokSession['stderr']
    }> = {}) {
        this.stdout = stdout
        this.stderr = stderr

        // 전역 스코프는 파일 스코프들이 이미 확장 규칙을 가지므로 규칙은
        // 비워 두고, 모듈 슬롯만 담는다.
        this.globalScope = new Scope({ session: this })
        this.globalScope.ruleList = createRuleList()
        this.globalFrame = createRunFrame(this.globalScope, null)
    }

    // 실행이 끝난 파일을 '@파일이름' 슬롯과 모듈 값으로 전역 환경에 등록한다.
    public registerExecutedModule(
        fileName: string,
        scope: Scope,
        frame: RunFrame,
    ): void {
        const moduleSlot = createModuleSlot(fileName, scope)
        const slotKey = this.globalScope.addSlot(moduleSlot)
        attachMentionBuilder(moduleSlot, slotKey, fileName)
        attachMentionBlockCall(moduleSlot, slotKey)

        this.globalFrame.set(slotKey, new ModuleObject(scope, frame))
    }

    addModule(moduleName: string, code: string): CodeFile {
        if (this.files[moduleName]) {
            throw new AlreadyRegisteredModuleError({
                resource: { moduleName: moduleName.toString() },
            })
        }

        const codeFile = new CodeFile(code, moduleName, this)

        this.files[moduleName] = codeFile
        return codeFile
    }

    async extend(extension: Extension): Promise<void> {
        this.extensions.push(extension)

        for (const { fileName, code, baseScope } of extension.capabilties
            .File || []) {
            const ranFrame = await this.addModule(fileName, code).run()

            if (baseScope) {
                this.useBaseFrame(ranFrame)
            }
        }
    }

    public useBaseFrame(frame: RunFrame): void {
        this.baseFrame = frame
    }

    async runModules<const T extends string[]>(
        fileNames: T,
    ): Promise<Record<T[number], PromiseSettledResult<Scope>>> {
        const codeFiles = fileNames.map((n) => this.files[n])
        const run = await this.withRuntimeContext(
            (c) =>
                Promise.allSettled(
                    codeFiles.map((codeFile) => codeFile.run(c)),
                ),
            {
                entry: new Set(codeFiles),
            },
        )

        const entries = Object.fromEntries(
            run.map((r, i) => [fileNames[i], r]),
        ) as Record<T[number], PromiseSettledResult<Scope>>

        return entries
    }

    public withRuntimeContext<T>(
        func: (content: RuntimeContext) => Promise<T>,
        providedContext: Partial<RuntimeContext> &
            Pick<RuntimeContext, 'entry'>,
    ): Promise<T> {
        if (this.runtimeContext && this.runtimeContext !== providedContext) {
            throw new Error('이전에 실행한 세션이 아직 종료되지 않았습니다.')
        }

        const context = {
            throttle: providedContext.throttle ?? 0,
            abort: new AbortController(),
            entry: providedContext.entry,
        }

        this.runtimeContext = context

        return func(context).finally(() => {
            this.runtimeContext = null
        })
    }

    public async runFFI(
        runtime: string,
        code: string,
        args: Map<SlotKey, ValueType>,
        callerFrame: RunFrame,
    ): Promise<ValueType> {
        const foundCapabilities = this.extensions.flatMap(
            (ext) =>
                ext.capabilties.FFI?.filter((c) => c.runtimeId === runtime) ||
                [],
        )

        if (foundCapabilities.length === 0) {
            throw new FFIRuntimeNotFound({
                resource: { runtimeName: runtime },
            })
        }

        if (foundCapabilities.length > 1) {
            throw new MultipleFFIRuntimeError({
                resource: { runtimeName: runtime },
            })
        }

        const capability = foundCapabilities[0]

        try {
            const readableArgs = new Map(
                args
                    .entries()
                    .filter(([k]) => k.description)
                    .map(([k, v]) => [k.description!, v]),
            )

            const result = await capability.run(code, readableArgs, callerFrame)
            return result
        } catch (error) {
            if (error instanceof ErrorInFFIExecution) {
                throw error
            }

            if (error instanceof Error) {
                throw new ErrorInFFIExecution({
                    message: `FFI 실행 중 오류 발생: ${error.message}`,
                })
            }

            throw new ErrorInFFIExecution({
                message: `FFI 실행 중 알 수 없는 오류 발생: ${String(error)}`,
            })
        }
    }

    public async tick(): Promise<void> {
        if (this.tickCounter++ % THREAD_YIELD_INTERVAL === 0) {
            await new Promise((ok) => setTimeout(ok, 0))
        }
    }
}
