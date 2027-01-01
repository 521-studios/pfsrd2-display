import React, { createContext, useEffect, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import Markdown from '../shared/Markdown'
import { booksToRead, fetchBooks, gatherLicences, licenceOf, unreadBooks } from './licences'
import OGL_TEXT from './oglText'

const ORC_URL = 'https://azoralaw.com/orclicense/'
const out = { target: '_blank', rel: 'noreferrer' }

const Lines = ({ of }) => <ul className="Licence__lines">{of.map((l) => <li key={l}><Markdown text={l} /></li>)}</ul>

// The ORC's own notice, for the books credited in `lines`.
const Orc = ({ lines }) => (
  <>
    <h4>ORC Notice</h4>
    <p>This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available online at various locations. All warranties are disclaimed as set forth therein. <a href={ORC_URL} {...out}>Read the ORC License</a></p>
    <p>This product is based on the following Licensed Material:</p>
    <Lines of={lines} />
    <p>Reserved Material elements in this product include, but may not be limited to: all elements designated as Reserved Material under the ORC License.</p>
  </>
)

const Ogl = ({ ogl, older }) => (
  <>
    <h4>Open Game License</h4>
    {ogl.map(({ name, lines, except }) => (
      <React.Fragment key={name}>
        <p>{name} is Open Game Content, under the Open Game License Version 1.0a{except.length > 0 && `, except what is under the ORC License: ${except.join(', ')}`}.</p>
        <Lines of={lines} />
      </React.Fragment>
    ))}
    {older.pieces.length > 0 && (
      <>
        <p>This entry also contains text from older books, under the Open Game License Version 1.0a:</p>
        <Lines of={older.pieces} />
        {older.lines.length > 0 && <><p>Those books:</p><Lines of={older.lines} /></>}
      </>
    )}
    <details className="Licence__ogl">
      <summary>Open Game License Version 1.0a, the whole text</summary>
      <Markdown block text={OGL_TEXT} />
    </details>
  </>
)

// { get, licensesUrl } from an app that shows this under its entries, so a rule opened inside one has it too (RuleHost).
export const LicenceContext = createContext(null)

// qw4rw: which licence an entry is under, and who to credit, from the record it carries. Closed it's one line.
// get(path): the app's rules API, for books the record names but doesn't credit; asked only once it's opened.
// licensesUrl: the page that lists every 521 app's licences.
export default function EntryLicence({ data, get, licensesUrl }) {
  const [open, setOpen] = useState(false)
  const [books, setBooks] = useState({})
  const line = useRef(null)
  // The latest, and not a reason to ask again: an app may pass a new one each render.
  const ask = useRef(get)
  useEffect(() => { ask.current = get })
  const pieces = useMemo(() => [{ name: data.name || 'This entry', license: data.license || null, entry: data }], [data])
  const wanted = useMemo(() => booksToRead(pieces), [pieces])
  const need = wanted.filter((b) => !(b in books)).join('\n')
  useEffect(() => {
    if (!open || !need) return undefined
    let live = true
    fetchBooks(ask.current, need.split('\n')).then((got) => live && setBooks((b) => ({ ...b, ...got })))
    return () => { live = false }
  }, [open, need])

  const ready = open && !need
  // Before the books are read it's what the record alone shows, which the line can say already.
  const all = useMemo(() => gatherLicences(pieces, books), [pieces, books])
  const found = ready ? all : null
  const own = licenceOf(data)
  const orc = own === 'ORC' || own === 'both' || all.orc.length > 0 || all.ogl.some((o) => o.except.length > 0)
  const ogl = own === 'OGL' || own === 'both' || all.ogl.length > 0 || all.older.pieces.length > 0
  const under = [orc && 'ORC License', ogl && 'Open Game License 1.0a'].filter(Boolean).join(' and ')
  const missing = ready ? unreadBooks(pieces, books) : []
  const retry = () => {
    setBooks((b) => Object.fromEntries(Object.entries(b).filter(([, r]) => r?.line)))
    line.current.focus() // the button goes while it reads
  }
  return (
    <details className="Licence" data-testid="entry-licence" open={open} onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary ref={line}>License: {under || 'none we can read'}</summary>
      {open && !ready && <p role="status">Reading the credits…</p>}
      {found && (
        <div className="Licence__body">
          {missing.length > 0 && <p role="alert">This isn’t complete. We couldn’t get the credit of: {missing.join(', ')}. <button type="button" className="Monster__rule-button" onClick={retry}>Try again</button></p>}
          {!own && <p>This came without a license we can read.</p>}
          {own && found.none.length > 0 && <p>Part of this came without a license we can read.</p>}
          {found.orc.length > 0 && <Orc lines={found.orc} />}
          {(found.ogl.length > 0 || found.older.pieces.length > 0) && <Ogl ogl={found.ogl} older={{ ...found.older, pieces: found.older.pieces.map((p) => p.slice(pieces[0].name.length + 2)) }} />}
          {licensesUrl && <p><a href={licensesUrl} {...out}>All 521 Studios licenses</a></p>}
        </div>
      )}
    </details>
  )
}

Lines.propTypes = { of: PropTypes.arrayOf(PropTypes.string).isRequired }
Orc.propTypes = { lines: PropTypes.arrayOf(PropTypes.string).isRequired }
Ogl.propTypes = { ogl: PropTypes.array.isRequired, older: PropTypes.object.isRequired }
EntryLicence.propTypes = { data: PropTypes.object.isRequired, get: PropTypes.func.isRequired, licensesUrl: PropTypes.string }
