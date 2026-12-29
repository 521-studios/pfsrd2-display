import { entryKey } from './entryKey'

// What a linked rule's box shows, from what the app's get(path) has already answered.
// Answers are kept for each get, so an app that passes the same function gets instant
// reopening. Failures aren't kept: Try again asks again.
const answers = new WeakMap()
const kept = (get) => answers.get(get) || answers.set(get, new Map()).get(get)

const lookupPath = (link) => `/entries/by-aonid/${encodeURIComponent(link['game-obj'])}/${encodeURIComponent(link.aonid)}`
const entryPath = (id) => `/entries/${encodeURIComponent(id)}/full`

// { data } | { choices: entries, one of which the reader picks } | { need: path to fetch }.
// Two printings can share an AoN id; the creature's own edition wins when only one has it.
export function ruleState(get, link, { edition, picked }) {
  let id = picked || entryKey(link)
  if (!id) {
    const found = kept(get).get(lookupPath(link))
    if (!found) return { need: lookupPath(link) }
    const entries = found.matches ? found.matches.map((m) => m.entry) : [found.entry]
    const own = entries.filter((e) => e.edition === edition)
    const only = entries.length === 1 ? entries[0] : own.length === 1 ? own[0] : null
    if (!only) return { choices: entries }
    id = entryKey(only)
  }
  const data = kept(get).get(entryPath(id))
  return data ? { data } : { need: entryPath(id) }
}

export async function fetchRule(get, path) {
  const found = await get(path)
  if (!found) throw new Error(`no answer for ${path}`)
  if (path.startsWith('/entries/by-aonid/')) {
    const entries = found.matches ? found.matches.map((m) => m.entry) : [found.entry]
    if (!entries.length || !entries.every(entryKey)) throw new Error(`no entry in the answer for ${path}`)
  } else if (!found.name) throw new Error(`no entry in the answer for ${path}`)
  kept(get).set(path, found)
}
