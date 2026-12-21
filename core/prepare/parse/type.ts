import { Node } from '@dalbit-yaksok/core'

export interface DirectReplacer {
    tokenRange: [number, number]
    instance: Node
}
