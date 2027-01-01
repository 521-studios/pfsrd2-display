import { useSyncExternalStore } from 'react'

// Every call the page makes to an API goes through here, so the one thing that refuses them
// all, a limit on requests from one connection, is said once and in plain words (TooMany.jsx).
let refused = 0 // when the last 429 came; 0 once a later call was let in
const listeners = new Set()
const set = (at) => {
  refused = at
  for (const fn of listeners) fn()
}
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const useTooMany = () => useSyncExternalStore(subscribe, () => refused > 0)

export async function apiFetch(...args) {
  const asked = performance.now()
  const res = await fetch(...args)
  if (res.status === 429) set(performance.now())
  // Of calls made together some get in and some don't, so only one asked after the refusal ends it.
  else if (refused && asked > refused) set(0)
  return res
}
