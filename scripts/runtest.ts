import { YaksokSession } from '@dalbit-yaksok/core'
import { statistics } from '@dalbit-yaksok/statistics'

const session = new YaksokSession()
await session.extend(statistics)

await session
    .addModule(
        '장치',
        `
약속, (음식 10)을 맛있게 만들기
    음식 + "을/를 맛있게 만들었습니다." 보여주기
`,
    )
    .run()
