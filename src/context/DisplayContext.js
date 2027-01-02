import React, { createContext, useContext } from 'react'
import { changeSources, isPathAdded, isPathChanged } from '../shared/patches'

const DisplayContext = createContext({
  onRoll: null,
  onLoadMonster: null,
  onOpenLink: null,
  get: null,
  edition: null,
  rules: null, // the line's open rules (RuleHost)
  around: null, // keys of the rules this is drawn inside
  editLabel: null,
  onEdit: null,
  editSpan: null,
  editNote: null,
  editing: null,
  sectionEnd: null,
  openSections: false,
  imageBaseUrl: '',
  monsterName: '',
  changedPaths: null,
  crossed: null, // a Set of the offensive actions crossed out, as JSON pointers
  appliedTemplates: null,
})

export const DisplayProvider = DisplayContext.Provider

export function useDisplay() {
  return useContext(DisplayContext)
}

// A rules card's own values. Links in it open only inside a stat block, which passes get on.
export function useCardDisplay(name) {
  const { get, edition, around } = useDisplay()
  return { monsterName: name, onRoll: () => {}, onLoadMonster: () => {}, changedPaths: null, get, edition, around }
}

/**
 * Check if a JSON Pointer path was changed by a template patch.
 */
export function useIsChanged(path) {
  const { changedPaths } = useDisplay()
  return isPathChanged(changedPaths, path)
}

/**
 * Check if a JSON Pointer path was ADDED by a template (new entry), as
 * opposed to merely containing a modified field.
 */
export function useIsAdded(path) {
  const { changedPaths } = useDisplay()
  return isPathAdded(changedPaths, path)
}

export function useChangeSources(path) {
  const { changedPaths } = useDisplay()
  return changeSources(changedPaths, path)
}

export default DisplayContext
