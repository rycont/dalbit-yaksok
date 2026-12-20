import { YaksokSession } from '@dalbit-yaksok/core'

const session = new YaksokSession()

await session.addModule('run', `"줄바꿈이\n있는 문자열" 보여주기`).run()
