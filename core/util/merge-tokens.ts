import type { Node, Token } from '../mod.ts'

export function getTokensFromNodes(nodes: Node[]): readonly Token[] {
    return nodes.flatMap((node) => node.tokens)
}
