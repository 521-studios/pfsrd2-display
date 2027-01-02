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

// Said where the failure is too: a phone's keyboard covers the bar at the foot (TooMany.jsx).
export const TOO_MANY = 'Too many requests. Wait a minute, then try again.'

export async function apiFetch(...args) {
  const asked = performance.now()
  const ends = () => refused && asked > refused && set(0)
  let res
  try {
    res = await fetch(...args)
  } catch (e) {
    if (e.name !== 'AbortError') ends() // it's the connection now
    throw e
  }
  if (res.status === 429) set(performance.now())
  // Of calls made together some get in and some don't, so only one asked after the refusal ends it.
  else ends()
  return res
}
