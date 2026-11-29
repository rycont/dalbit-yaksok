import { YaksokSession } from '@dalbit-yaksok/core'

const session = new YaksokSession()

await session
    .addModule(
        'main',
        `이름 = "홍길동" + 37
이름 보여주기`,
    )
    .run()
