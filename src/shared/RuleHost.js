import React, { Component, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import PropTypes from 'prop-types'
import ConditionCard from '../entries/ConditionCard'
import SkillCard from '../entries/SkillCard'
import SpellCard from '../entries/SpellCard'
import { DisplayProvider, useDisplay } from '../context/DisplayContext'
import EntryLicence, { LicenceContext } from '../licences/EntryLicence'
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
  const licence = useContext(LicenceContext)
  const [get] = useState(() => display.get) // answers are kept per function, and an app may pass a new one each render
  const [picked, setPicked] = useState(null)
  const [failed, setFailed] = useState(false)
  const [, setLoaded] = useState(0)
  const { data, choices, need } = ruleState(get, link, { edition: display.edition, picked })
  useEffect(() => {
    if (!need || failed) return undefined
    let live = true
    fetchRule(get, need).then(() => live && setLoaded((n) => n + 1), (e) => {
      console.error(`Couldn't load ${link.name}:`, e)
      if (live) setFailed(true)
    })
    return () => { live = false }
  }, [get, need, failed, link.name])

  const Card = cardFor(link)
  return (
    <>
      {/* One element throughout: screen readers announce a live region's changes, not its arrival. */}
      <span role="status">
        {failed || data ? null : <><strong className="Monster__ability-name">{link.name}</strong> {need ? 'Loading…' : 'is printed in more than one book:'}</>}
      </span>
      {failed ? (
        <>
          <span role="alert">Couldn’t load {link.name}.</span>{' '}
          <button type="button" className="Monster__rule-button" onClick={() => { setFailed(false); onPick() }}>Try again</button>
        </>
      ) : data ? (
        <DisplayProvider value={{ ...display, around: [...(display.around || []), ruleKey(link)] }}>
          <CardBoundary name={link.name}><Card data={data} /></CardBoundary>
          {licence && <CardBoundary name={`the license of ${link.name}`}><EntryLicence data={data} {...licence} /></CardBoundary>}
        </DisplayProvider>
      ) : choices?.map((e) => (
        <div key={entryKey(e)}>
          <button type="button" className="Monster__rule-button" onClick={() => { setPicked(entryKey(e)); onPick() }}>
            {[e.source, e.edition].filter(Boolean).join(', ') || e.name}
          </button>
        </div>
      ))}
    </>
  )
}

const printedBefore = (a, b) => !!(a.compareDocumentPosition(b) & 4) // Node.DOCUMENT_POSITION_FOLLOWING

// Where the box of a name in rules text goes, as { parent, before }: under its table, or
// its line up to a <br>, or its list item or paragraph. null when the text ends first, and
// for any other line: the host draws it.
function placeInText(button) {
  const text = button.closest('.Markdown')
  if (!text) return null
  const inside = (el) => (el && text.contains(el) ? el : null)
  const table = inside(button.closest('.Markdown__table'))
  if (table) return { parent: table.parentNode, before: table.nextSibling }
  const blockOf = (el) => inside(el.closest('li, p, h1, h2, h3, h4, h5, h6'))
  const block = blockOf(button)
  const br = [...text.querySelectorAll('br')].find((b) => printedBefore(button, b) && b.closest('.Markdown') === text && (!block || blockOf(b) === block))
  if (br) return { parent: br.parentNode, before: br.nextSibling }
  if (!block) return null
  return block.tagName === 'LI'
    ? { parent: block, before: [...block.children].find((c) => (c.ruleButton && printedBefore(button, c)) || /^[OU]L$/.test(c.tagName)) || null }
    : { parent: block.parentNode, before: block.nextSibling }
}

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
