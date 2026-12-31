// The templates on a creature, in the order they're applied. Each entry: { template, selections, patches, creature, templateData }.

// Elite and Weak change a finished creature's numbers, so anything else goes under the first of them (n84cq).
const isAdjustment = ({ name }) => name === 'Elite' || name === 'Weak'
export function placeFor(stack, template) {
  const at = isAdjustment(template) ? -1 : stack.findIndex((e) => isAdjustment(e.template))
  return at < 0 ? stack.length : at
}

// The stack with entries applied, in order, over the kept ones. apply(creature, entry) gives an entry's new results.
export async function replay(base, kept, entries, apply) {
  const stack = [...kept]
  for (const entry of entries) {
    stack.push({ ...entry, ...(await apply(stack.at(-1)?.creature ?? base, entry)) })
  }
  return stack
}

// The stack with some entries' choices replaced: { [index]: choices }.
export const withPicks = (stack, picks) => stack.map((e, i) => (picks[i] ? { ...e, selections: picks[i] } : e))
