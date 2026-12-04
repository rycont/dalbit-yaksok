import { RuleList } from '@dalbit-yaksok/core'

export function concatRuleList(items: (RuleList | undefined)[]): RuleList {
    if (items.length < 2) {
        return (
            items[0] ?? {
                statement: [],
            }
        )
    }

    const rest = concatRuleList(items.slice(1))

    return {
        statement: (items?.[0]?.statement || []).concat(rest.statement || []),
    }
}

export function createRuleList(): RuleList {
    return {
        statement: [],
    }
}
