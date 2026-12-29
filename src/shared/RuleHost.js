import React, { Component, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import PropTypes from 'prop-types'
import ConditionCard from '../entries/ConditionCard'
import SkillCard from '../entries/SkillCard'
import SpellCard from '../entries/SpellCard'
import { DisplayProvider, useDisplay } from '../context/DisplayContext'
import { entryKey } from './entryKey'
import { ruleKey } from './links'
import { fetchRule, ruleState } from './ruleData'

const cardFor = (link) => ({ Conditions: ConditionCard, Skills: SkillCard, Spells: SpellCard })[link['game-obj']]

// A malformed entry breaks its own box, not the stat block.
class CardBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <span role="alert">Couldn’t show {this.props.name}.</span> : this.props.children
  }
}

const Rule = ({ link, onPick }) => {
  const display = useDisplay()
  const [get] = useState(() => display.get) // answers are kept per function, and an app may pass a new one each render
  const [picked, setPicked] = useState(null)
  const [error, setError] = useState(null)
  const [, setLoaded] = useState(0)
  const { data, choices, need } = ruleState(get, link, { edition: display.edition, picked })
  useEffect(() => {
    if (!need || error) return undefined
    let live = true
    fetchRule(get, need).then(() => live && setLoaded((n) => n + 1), (e) => {
      console.error(`Couldn't load ${link.name}:`, e)
      if (live) setError(e)
    })
    return () => { live = false }
  }, [get, need, error, link.name])

  if (data) {
    const Card = cardFor(link)
    return (
      <DisplayProvider value={{ ...display, around: [...(display.around || []), ruleKey(link)] }}>
        <CardBoundary name={link.name}><Card data={data} /></CardBoundary>
      </DisplayProvider>
    )
  }
  if (error) {
    return (
      <>
        <span role="alert">Couldn’t load {link.name}.</span>{' '}
        <button type="button" className="Monster__rule-button" onClick={() => { setError(null); onPick() }}>Try again</button>
      </>
    )
  }
  if (choices) {
    return (
      <>
        <div><strong className="Monster__ability-name">{link.name}</strong> is printed in more than one book:</div>
        {choices.map((e) => (
          <div key={entryKey(e)}>
            <button type="button" className="Monster__rule-button" onClick={() => { setPicked(entryKey(e)); onPick() }}>
              {[e.source, e.edition].filter(Boolean).join(', ') || e.name}
            </button>
          </div>
        ))}
      </>
    )
  }
  return <><strong className="Monster__ability-name">{link.name}</strong> <span role="status">Loading…</span></>
}

// Where the box of a name in rules text goes: under its table, list item or paragraph,
// as { parent, before }. null for the last paragraph and any other line: the host draws it.
function placeInText(button) {
  const text = button.closest('.Markdown')
  const block = button.closest('.Markdown__table') || button.closest('li, p, h1, h2, h3, h4, h5, h6')
  if (!text) return null
  if (block && text.contains(block)) {
    return block.tagName === 'LI'
      ? { parent: block, before: [...block.children].find((c) => /^[OU]L$/.test(c.tagName)) || null }
      : { parent: block.parentNode, before: block.nextSibling }
  }
  let node = button
  while (node.parentNode !== text) node = node.parentNode
  while (node && !node.matches?.('[data-paragraph]')) node = node.nextSibling
  return node && { parent: text, before: node.nextSibling }
}

const printedBefore = (a, b) => !!(a.compareDocumentPosition(b) & 4) // Node.DOCUMENT_POSITION_FOLLOWING

// A box inside text that Markdown set as HTML. React leaves that HTML alone until the
// text changes, and Markdown closes its boxes then.
const InText = ({ button, children }) => {
  const [holder] = useState(() => document.createElement('div'))
  useLayoutEffect(() => {
    const place = placeInText(button)
    if (!place) return undefined
    holder.ruleButton = button
    let { before } = place
    while (before?.ruleButton && printedBefore(before.ruleButton, button)) before = before.nextSibling
    place.parent.insertBefore(holder, before)
    return () => holder.remove()
  }, [holder, button])
  return createPortal(children, holder)
}

// One printed line of a stat block. When the app passed `get`, the links inside it
// (EntryLink, Markdown) open and close their rule's card, drawn under the line.
const RuleHost = ({ children }) => {
  const display = useDisplay()
  const [open, setOpen] = useState([]) // { id, link, button, inText }, in printed order
  const close = useCallback((id) => setOpen((now) => (now.some((o) => o.id === id) ? now.filter((o) => o.id !== id) : now)), [])
  if (!display.get) return children
  const isOpen = (id) => open.some((o) => o.id === id)
  const toggle = (id, link, button) => {
    if (isOpen(id)) return close(id)
    const at = open.findIndex((o) => printedBefore(button, o.button))
    const box = { id, link, button, inText: !!placeInText(button) }
    setOpen(at < 0 ? [...open, box] : [...open.slice(0, at), box, ...open.slice(at)])
  }
  return (
    <>
      <DisplayProvider value={{ ...display, rules: { isOpen, toggle, close } }}>{children}</DisplayProvider>
      {open.map(({ id, link, button, inText }) => {
        const box = (
          <div className="Monster__uma-expansion Monster__rule" id={`${id}-rule`}>
            <Rule link={link} onPick={() => button.focus({ preventScroll: true })} />
          </div>
        )
        return inText ? <InText button={button} key={id}>{box}</InText> : <React.Fragment key={id}>{box}</React.Fragment>
      })}
    </>
  )
}

CardBoundary.propTypes = { name: PropTypes.string, children: PropTypes.node }
Rule.propTypes = { link: PropTypes.object.isRequired, onPick: PropTypes.func.isRequired }
InText.propTypes = { button: PropTypes.object.isRequired, children: PropTypes.node }
RuleHost.propTypes = { children: PropTypes.node }

export default RuleHost
