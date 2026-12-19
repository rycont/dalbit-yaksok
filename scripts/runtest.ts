import { YaksokSession } from '@dalbit-yaksok/core'

const session = new YaksokSession()
const c = session.addModule('a', `자리표 = (1, 2`)

await c.run()
