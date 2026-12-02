import { RuleList } from '@dalbit-yaksok/core'

export function concatRuleList(items: (RuleList | undefined)[]): RuleList {
    if (items.length < 2) {
        return (
            items[0] ?? {
                statement: [],
                sr: [],
                value: [],
            }
        )
    }

    const rest = concatRuleList(items.slice(1))

    return {
        statement: (items?.[0]?.statement || []).concat(rest.statement || []),
        sr: (items?.[0]?.sr || []).concat(rest.sr || []),
        value: (items?.[0]?.value || []).concat(rest.value || []),
    }
}

export function createRuleList(): RuleList {
    return {
        statement: [],
        sr: [],
        value: [],
    }
}
