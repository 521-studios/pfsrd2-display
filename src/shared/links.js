import React, { useEffect, useId } from 'react'
import PropTypes from 'prop-types'
import { useDisplay } from '../context/DisplayContext'
import { useEntryLinks } from '../context/EntryLinks'

// Rules a stat block can open in place (ow53). Links to anything else stay text.
const OPENABLE = new Set(['Conditions', 'Spells', 'Skills'])

export const isOpenable = (link) => !!link && OPENABLE.has(link['game-obj'])

export const ruleKey = (link) => `${link['game-obj']}:${link.aonid ?? link.name}`

// The links that open from here. One to a rule already open around this text doesn't, or
// Diplomacy, which names itself, would open forever.
export const openableFrom = ({ rules, onOpenLink, around }) => (link) =>
  !!(rules || onOpenLink) && isOpenable(link) && !around?.includes(ruleKey(link))

// The rest of the names, on a page of rules (EntryLinks): they open their own entry.
export function useLinks() {
  const display = useDisplay()
  const { onOpenEntry, canOpen } = useEntryLinks()
  const inPlace = openableFrom(display)
  const opensEntry = (link) => !!(onOpenEntry && link) && !inPlace(link) && !display.around?.includes(ruleKey(link)) && !!canOpen?.(link)
  return { inPlace, opensEntry, opens: (link) => inPlace(link) || opensEntry(link), openEntry: (link) => onOpenEntry(linkPayload(link)) }
}

// What onOpenLink receives. Links carry an aonid; an
// entry_id or game_id only if the data has one.
export function linkPayload(link) {
  const p = { 'game-obj': link['game-obj'], aonid: link.aonid, name: link.name }
  if (link['entry-id']) p.entry_id = link['entry-id']
  if (link['game-id']) p.game_id = link['game-id']
  return p
}

// Wraps children in a button that opens the link, only when the link is a condition,
// spell or skill and the consumer passed get (it opens in place, see RuleHost) or
// onOpenLink; otherwise plain children.
// `after` is punctuation that follows the link (0m3x): a button is an atomic inline
// and Chrome will break a line right after one, even before a ',' (a word joiner
// doesn't stop it), so the two share a nowrap span.
export function EntryLink({ link, after, children }) {
  const { onOpenLink, rules: host } = useDisplay()
  const { opens, inPlace, openEntry } = useLinks()
  const rules = inPlace(link) ? host : null // only a rule that opens in place has a box
  const id = useId()
  const key = link ? ruleKey(link) : null
  const close = host?.close
  useEffect(() => () => close?.(id), [close, id, key]) // the name went, or now names another rule
  if (!opens(link)) return <>{children}{after}</>
  const button = (
    <button type="button" className="Monster__link" aria-expanded={rules ? rules.isOpen(id) : undefined}
      aria-controls={rules?.isOpen(id) ? `${id}-rule` : undefined}
      onClick={(e) => (rules ? rules.toggle(id, link, e.currentTarget) : inPlace(link) ? onOpenLink(linkPayload(link)) : openEntry(link))}>
      {children}
    </button>
  )
  return after ? <span className="Monster__nobreak">{button}{after}</span> : button
}

export const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Turns the first mention of each openable link's name in rendered HTML text into a
// <button data-link="i">, skipping tags and text already inside a button. The
// caller handles clicks by delegation and maps data-link back to links[i].
export function injectLinks(html, links) {
  links.forEach((link, i) => {
    if (!link.name) return
    const re = new RegExp(`(^|[^\\w])(${escapeRe(escapeHtml(link.name))})(?![\\w])([,.;:)\\]]*)`, 'i')
    let inButton = 0
    let done = false
    html = html.split(/(<[^>]+>)/).map((part) => {
      if (part.startsWith('<')) {
        if (/^<button\b/i.test(part)) inButton++
        else if (/^<\/button>/i.test(part)) inButton--
        return part
      }
      if (done || inButton > 0) return part
      return part.replace(re, (m, pre, name, after) => {
        done = true
        const button = `<button type="button" class="Monster__link" data-link="${i}">${name}</button>`
        return `${pre}${after ? `<span class="Monster__nobreak">${button}${after}</span>` : button}`
      })
    }).join('')
  })
  return html
}

EntryLink.propTypes = { link: PropTypes.object, after: PropTypes.string, children: PropTypes.node }
