import { YaksokSession } from '@dalbit-yaksok/core'

const session = new YaksokSession()

const c = session.addModule(
    'a',
    `사사전전 = {길동이: "10살"}
사사전전 보여주기
사사전전["길동이"]보여주기
사사건건 = [10, 20, 30]
사사건건 보여주기
사사건건[2] 보여주기
(사사건건[2]을 문자로 바꾸기)의 값 종류 보여주기`,
)

await c.run()
