// The id to look an entry up by, for a search row, a ContentRef or an entry's own JSON.
// Two entries can share a game_id (the Phantasmal Minion monster and spell), so the
// entry id comes first. pfsrd2-data-api takes either wherever it takes an id.
export function entryKey(entry) {
  if (!entry) return undefined
  return entry.entry_id || entry['entry-id'] || entry.game_id || entry['game-id'] || undefined
}
