import { YaksokSession } from '@dalbit-yaksok/core'

const session = new YaksokSession()

await session.addModule('main', `10 + 20 + 30 보여주기`).run()
