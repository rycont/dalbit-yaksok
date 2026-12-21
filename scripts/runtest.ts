import { YaksokSession } from '@dalbit-yaksok/core'
import { statistics } from '@dalbit-yaksok/statistics'

const session = new YaksokSession()
await session.extend(statistics)

await session
    .addModule(
        '장치',
        `약속, 네개(가, 나, 다, 라)
    "{가}/{나}/{다}/{라}" 보여주기

네개 [1, 2, 3, 4]`,
    )
    .run()
await session.addModule('main', `값 = 9\n@장치 이동하기(값, 2)`).run()
