import React from 'react'
import PropTypes from 'prop-types'
import { useDisplay } from '../context/DisplayContext'

// Rules a stat block can open in place (ow53). Links to anything else stay text.
const OPENABLE = new Set(['Conditions', 'Spells', 'Skills'])

export const isOpenable = (link) => !!link && OPENABLE.has(link['game-obj'])

// What onOpenLink receives. Links carry an aonid; a game_id only if the data has one.
export function linkPayload(link) {
  const p = { 'game-obj': link['game-obj'], aonid: link.aonid, name: link.name }
  if (link['game-id']) p.game_id = link['game-id']
  return p
}

// Wraps children in a button that opens the link, only when the consumer passed
// onOpenLink and the link is a condition, spell or skill; otherwise plain children.
export function EntryLink({ link, children }) {
  const { onOpenLink } = useDisplay()
  if (!onOpenLink || !isOpenable(link)) return children
  return (
    <button type="button" className="Monster__link" onClick={() => onOpenLink(linkPayload(link))}>
      {children}
    </button>
  )
}

export const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Turns the first mention of each openable link's name in rendered HTML text into a
// <button data-link="i">, skipping tags and text already inside a button. The
// caller handles clicks by delegation and maps data-link back to links[i].
export function injectLinks(html, links) {
  links.forEach((link, i) => {
    if (!link.name) return
    const re = new RegExp(`(^|[^\\w])(${escapeRe(escapeHtml(link.name))})(?![\\w])`, 'i')
    let inButton = 0
    let done = false
    html = html.split(/(<[^>]+>)/).map((part) => {
      if (part.startsWith('<')) {
        if (/^<button\b/i.test(part)) inButton++
        else if (/^<\/button>/i.test(part)) inButton--
        return part
      }
      if (done || inButton > 0) return part
      return part.replace(re, (m, pre, name) => {
        done = true
        return `${pre}<button type="button" class="Monster__link" data-link="${i}">${name}</button>`
      })
    }).join('')
  })
  return html
}

EntryLink.propTypes = { link: PropTypes.object, children: PropTypes.node }
