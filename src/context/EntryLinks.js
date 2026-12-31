import React, { createContext, useContext } from 'react'
import PropTypes from 'prop-types'
import { useDisplay } from './DisplayContext'
import { capitalize } from '../shared/utils'

// What a page of rules lets a card do (rkqgy). Each is optional; without them a card is as it
// is inside another app. Its own context, as every card sets its own display values.
//   onOpenEntry({ 'game-obj', aonid, name }): the card says its edition and links to the other
//     one, and names in its text open their entry
//   canOpen(link): which names; needed with onOpenEntry
//   onTrait(names): a trait is a button; "NE" is two, Neutral and Evil
const EntryLinks = createContext({})
export const EntryLinksProvider = EntryLinks.Provider
export const useEntryLinks = () => useContext(EntryLinks)

// " (Remastered) → Legacy", after a card's level, as on a creature.
export function EditionMark({ data }) {
  const { onOpenEntry } = useEntryLinks()
  const { around } = useDisplay()
  if (!onOpenEntry || !data?.edition || around?.length) return null // a rule opened inside a card is as before
  const others = [data.alternate_link].flat().filter((a) => a?.aonid != null)
  return (
    <span className="Monster__edition">
      {' ('}{capitalize(data.edition)}{')'}
      {others.map((other, i) => (
        <React.Fragment key={i}>
          {' '}<button type="button" className="Monster__alternateLink" onClick={() => onOpenEntry({ 'game-obj': other['game-obj'], aonid: other.aonid, name: other.name })}>→ {capitalize(other.alternate_type)}{others.length > 1 ? ` ${i + 1}` : ''}</button>
        </React.Fragment>
      ))}
    </span>
  )
}

EditionMark.propTypes = { data: PropTypes.object }
