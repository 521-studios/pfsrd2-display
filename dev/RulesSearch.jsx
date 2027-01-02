import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch, TOO_MANY, useTooMany } from './apiFetch.js'
import useRulesSearch from '../src/search/useRulesSearch.js'
import { EditionToggle, partners } from '../src/search/editions.js'
import { FacetSelect, LevelRange, TraitChips } from '../src/search/filters.js'
import { priceText } from '../src/search/TypeAhead.js'
import { capitalize } from '../src/shared/utils.js'
import { EntryLinksProvider, LabCreatureSearch, ENTRY_KINDS, entryKey } from '../src/index.js'
import {
  CREATURES, EMPTY, GROUPS, countFilters, countOf, entryIn, entryPath, flat, groupsWith, hasFilters, kindAndLevel,
  MAX_WORDS, levelProblem, onlyItems, onlySpells, openInAddress, pressType, readAddress, requests, settle, writeAddress,
} from './rulesSearch.js'

// The rules reference's one search (rkqgy): the bar, the results, and the open entry beside
// them, or over them on a phone. 521-Design's build spec says how it behaves.
const API = '/api/pfsrd2'
const PAGE = 50
const isPhone = () => window.matchMedia('(max-width: 760px)').matches
const count = (n) => n.toLocaleString('en')
const answer = async (res) => {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

// Which edition leads a result, kept on this device. Blocked storage starts on Remastered.
const EDITION_KEY = 'rules-reference:edition'
const savedEdition = () => {
  try { return localStorage.getItem(EDITION_KEY) === 'legacy' ? 'legacy' : 'remastered' } catch { return 'remastered' }
}
const saveEdition = (e) => {
  try { localStorage.setItem(EDITION_KEY, e) } catch { /* it still works until a reload */ }
}

// What a link in the rules can open: every kind the API has entries for.
// Archetypes aside: only the class ones have an entry yet (PFSRD2-Parser-phf0), so most links would lead nowhere.
const LINKED = new Set([...ENTRY_KINDS.filter((k) => k !== 'Archetypes'), 'Monsters', 'NPCs', 'Equipment', 'Weapons', 'Armor', 'Shields', 'Spells', 'Rituals', 'Conditions', 'Skills', 'Hazards', 'WeatherHazards', 'Curses', 'Diseases'])
const canOpen = (link) => LINKED.has(link['game-obj']) && link.aonid != null

const fromAddress = () => {
  const { open, ...search } = readAddress(window.location.search)
  const lab = window.history.state?.lab
  return { search, open: lab ? { lab } : open ? { id: open, stack: new URLSearchParams(window.location.search).get('stack') } : null }
}
// `depth` is how many entries were opened since the list, so "Results" can go back past them all.
const depth = () => window.history.state?.depth || 0
const goTo = (query, state, push = true) =>
  window.history[push ? 'pushState' : 'replaceState'](state, '', window.location.pathname + query)

// Entry({ entry, stack, onStackUsed, onOpen }) draws an open entry and
// labEntry(creature, onOpen) a Monster Lab one. searchLab is null where there's no sign-in, so no Monster Lab.
export default function RulesSearch({ Entry, labEntry, searchLab, signedIn, onSignIn }) {
  const start = useMemo(fromAddress, [])
  const [filters, setFilters] = useState(start.search) // all but the words, which the hook has
  const [open, setOpen] = useState(start.open) // { id, entry?, stack?, problem? } or { lab }
  const [edition, setEdition] = useState(savedEdition)
  const [groups, setGroups] = useState(GROUPS)
  const [idle, setIdle] = useState(null) // the counts with nothing asked for
  const [showFilters, setShowFilters] = useState(false)
  const tooMany = useTooMany()
  const box = useRef(null)
  const list = useRef(null)
  const typeRow = useRef(null)
  const pane = useRef(null)
  const lab = filters.lab && !!searchLab

  // Levels that can't be searched keep the last results.
  const crossed = levelProblem(filters)
  const usable = useRef({ ...filters, levelMin: '', levelMax: '' })
  if (!crossed) usable.current = filters
  const { q: _, lab: __, ...asked } = usable.current
  const groupsNow = useRef(groups)
  groupsNow.current = groups
  const fetchPage = useCallback(async (q, f, { limit, offset, counts }) => {
    const [page, rest] = await Promise.all(requests(groupsNow.current, { ...EMPTY, ...f, q }, { limit, offset, counts })
      .map((p) => apiFetch(`${API}/search?${p}`).then(answer)))
    return { results: (page.results || []).map(flat), total: page.total, counts: page.counts && { ...rest?.counts, ...page.counts } }
  }, [])
  const found = useRulesSearch({ search: fetchPage, filters: asked, edition, limit: PAGE, counts: groups, initialQuery: start.search.q })
  const words = found.query.trim()
  const isIdle = !lab && !found.asked && !crossed
  // No number is better than one for another search.
  const counts = crossed ? null : found.asked ? found.counts : idle

  useEffect(() => {
    let live = true
    fetchPage('', EMPTY, { limit: 1, offset: 0, counts: true }).then((r) => live && setIdle(r.counts), (e) => console.error('No counts:', e))
    return () => { live = false }
  }, [groups, fetchPage])
  useEffect(() => {
    apiFetch(`${API}/types`).then(answer).then((ts) => setGroups(groupsWith(ts.map((t) => t.type))), (e) => console.error('No types:', e))
    if (window.matchMedia('(pointer: fine)').matches) box.current?.focus()
    const back = () => {
      const { search, open: now } = fromAddress()
      setFilters(search)
      found.setQuery((was) => (was.trim() === search.q ? was : search.q)) // the same words keep the rows
      setOpen((was) => (was?.id && was.id === now?.id ? was : now))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Typing and filters replace the address; opening an entry adds a step.
  useEffect(() => {
    // Safari refuses more than 100 of these in 10 seconds; the next change catches up.
    try { goTo(writeAddress(window.location.search, { ...filters, q: found.query }), window.history.state, false) } catch (e) { console.warn(e) }
  }, [filters, found.query])

  // Another search starts at its top; coming back to this one doesn't move it.
  const searched = writeAddress('', { ...filters, q: found.query })
  useEffect(() => {
    list.current.scrollTop = 0
    list.current.parentElement.scrollTop = 0 // a phone's page scrolls whole
  }, [searched])

  // A phone's types are one line that scrolls: one that's pressed is in sight. The first counts move them.
  useEffect(() => {
    const row = typeRow.current.getBoundingClientRect()
    const pressed = [...typeRow.current.querySelectorAll('[aria-pressed=true]')].map((b) => b.getBoundingClientRect())
    if (pressed.length && !pressed.some((b) => b.left >= row.left && b.right <= row.right)) typeRow.current.scrollLeft += pressed[0].left - row.left - 12
  }, [filters.types, lab, !!counts]) // eslint-disable-line react-hooks/exhaustive-deps -- not at each answer: the row may have been scrolled

  const openNow = useRef(open)
  openNow.current = open
  const openEntry = useCallback((what) => { // a result, or an id or a link's "Feats:12"
    const entry = typeof what === 'string' ? null : what
    const id = entry ? entryKey(entry) : what
    if (openNow.current?.entry && openNow.current.id === id) return // its templates and runes stay
    goTo(openInAddress(window.location.search, id, CREATURES.has(entry?.type)), { depth: depth() + 1 })
    setOpen({ id, entry })
  }, [])
  const openLab = ({ id, name, author_name }) => {
    const creature = { id, name, author_name }
    goTo(openInAddress(window.location.search, null), { depth: depth() + 1, lab: creature })
    setOpen({ lab: creature })
  }
  const showResults = () => {
    if (depth()) return window.history.go(-depth())
    goTo(openInAddress(window.location.search, null), null, false)
    setOpen(null)
  }

  // An id from the address or a link is looked up: it may be an old one, or a kind's AoN id.
  useEffect(() => {
    if (!open?.id || open.entry || open.problem) return undefined
    let live = true
    ;(async () => {
      try {
        const res = await apiFetch(API + entryPath(open.id))
        const entry = res.status === 409 ? entryIn(await res.json()) : res.status === 404 ? null : entryIn(await answer(res))
        if (!live) return
        if (!entry) return setOpen({ ...open, problem: 'gone' })
        const id = entryKey(entry)
        if (!new URLSearchParams(window.location.search).has('creature')) goTo(openInAddress(window.location.search, id, CREATURES.has(entry.type)), window.history.state, false)
        setOpen({ ...open, id, entry })
      } catch (e) {
        console.error('Could not open', open.id, e)
        if (live) setOpen({ ...open, problem: 'failed' })
      }
    })()
    return () => { live = false }
  }, [open])

  // A new entry starts at its top. It takes the focus on a phone, where it covers the list, and
  // when the button that opened it went with the entry it was in.
  const openKey = open?.lab ? `lab:${open.lab.id}` : open?.id
  const lastOpen = useRef(null)
  useEffect(() => {
    const before = lastOpen.current
    lastOpen.current = openKey
    if (before === null) return // the first draw
    if (openKey) {
      pane.current.scrollTop = 0
      const at = document.activeElement
      if (isPhone() || at === document.body || pane.current.contains(at)) pane.current.focus({ preventScroll: true })
    } else if (before) {
      list.current?.querySelector(`[data-id="${CSS.escape(before)}"]`)?.focus({ preventScroll: true })
    }
  }, [openKey])
  if (lastOpen.current === null && !openKey) lastOpen.current = undefined

  const change = (now) => setFilters((was) => settle({ ...was, ...now }))
  const press = (name) => change({ lab: false, types: pressType(filters.types, name) })
  const clearFilters = () => change({ levelMin: '', levelMax: '', traits: [], category: '', tradition: '' })
  const links = useMemo(() => ({
    canOpen,
    onOpenEntry: (link) => openEntry(`${link['game-obj']}:${link.aonid}`),
    // Finds the others: the trait is added, the words and types go. A phone shows the list.
    onTrait: (names) => {
      const phone = isPhone()
      goTo(phone ? openInAddress(window.location.search, null) : window.location.search, phone ? null : { ...window.history.state, depth: depth() + 1 })
      if (phone) setOpen(null)
      setFilters((was) => settle({ ...was, lab: false, types: [], traits: [...new Set([...was.traits, ...names])] }))
      found.setQuery('')
    },
  }), [openEntry]) // eslint-disable-line react-hooks/exhaustive-deps

  const pressedTypes = groups.filter((g) => filters.types.includes(g.name)).flatMap((g) => g.types)
  const suggestTraits = async (prefix, selected, context) => {
    const p = new URLSearchParams({ limit: '10', ...(prefix && { q: prefix }), ...(context?.category && { category: context.category }), ...(context?.subcategory && { subcategory: context.subcategory }) })
    for (const t of pressedTypes.length ? pressedTypes : groups.flatMap((g) => g.types)) p.append('type', t)
    for (const t of selected) p.append('trait', t)
    return answer(await apiFetch(`${API}/search/traits?${p}`))
  }
  const loadFacets = async () => {
    const p = new URLSearchParams()
    for (const t of GROUPS.find((g) => g.name === 'Items').types) p.append('type', t)
    return (await answer(await apiFetch(`${API}/search/facets?${p}`))).categories
  }

  // Down and up from the box move through the rows.
  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step || !(e.target === box.current || e.target.closest?.('.result'))) return
    const rows = [...(list.current?.querySelectorAll('.result-open') || [])]
    const at = rows.indexOf(e.target.closest('.result')?.querySelector('.result-open'))
    const next = at + step < 0 ? box.current : rows[at + step]
    if (!next || (at < 0 && step < 0)) return
    e.preventDefault()
    next.focus()
  }

  const set = countFilters(filters)
  const state = ['rules', open && 'is-open', isIdle && 'is-idle', showFilters && 'filters-open'].filter(Boolean).join(' ')
  return (
    <div className={state} onKeyDown={onKeyDown}>
      <div className="rules-bar" role="search" aria-label="Rules">
        {lab ? null : (
          <div className="rules-row">
            <input
              ref={box} type="search" className="CreatureSearch__input rules-box" data-testid="rules-search"
              aria-label="Search creatures, spells, items, feats" placeholder="Search creatures, spells, items, feats…" autoComplete="off" maxLength={MAX_WORDS} enterKeyHint="search"
              value={found.query} onChange={(e) => found.setQuery(e.target.value)}
            />
            <button type="button" className={`filters-toggle${set || showFilters ? ' is-set' : ''}`} aria-expanded={showFilters} onClick={() => setShowFilters((o) => !o)}>
              Filters{set ? ` (${set})` : ''} {showFilters ? '▴' : '▾'}
            </button>
            <EditionToggle edition={edition} onChange={(e) => { setEdition(e); saveEdition(e) }} />
          </div>
        )}
        <div className="rules-types" ref={typeRow} role="group" aria-label="Type">
          {groups.map((g) => {
            const n = countOf(counts, g)
            const pressed = !lab && filters.types.includes(g.name)
            return (
              <button key={g.name} type="button" className="type-btn" aria-pressed={pressed} disabled={!lab && n === 0 && !pressed} data-testid={`type-${g.name}`} onClick={() => press(g.name)}>
                {g.name}{n == null ? null : <small> {count(n)}</small>}
              </button>
            )
          })}
          {searchLab ? <button type="button" className="type-btn" aria-pressed={lab} data-testid="type-lab" onClick={() => change({ ...EMPTY, lab: !lab })}>Monster Lab</button> : null}
        </div>
        {lab ? null : (
          <div className="rules-filters">
            <LevelRange min={filters.levelMin} max={filters.levelMax} onMin={(levelMin) => change({ levelMin })} onMax={(levelMax) => change({ levelMax })} block="CreatureSearch" />
            {onlyItems(filters) ? (
              <FacetSelect loadFacets={loadFacets} category={filters.category} subcategory={filters.subcategory} onCategory={(category) => change({ category, subcategory: '' })} onSubcategory={(subcategory) => change({ subcategory })} block="ItemSearch" />
            ) : null}
            {onlySpells(filters) ? (
              <select className="ItemSearch__facet-select" aria-label="tradition" value={filters.tradition} onChange={(e) => change({ tradition: e.target.value })}>
                <option value="">All traditions</option>
                {['arcane', 'divine', 'occult', 'primal'].map((t) => <option key={t} value={t}>{capitalize(t)}</option>)}
              </select>
            ) : null}
            <TraitChips
              value={filters.traits} onChange={(traits) => change({ traits })} block="CreatureSearch"
              suggest={(prefix, selected) => suggestTraits(prefix, selected, filters)}
              contextKey={JSON.stringify([filters.types, filters.category, filters.subcategory])}
            />
            {hasFilters(filters) ? <button type="button" className="text-btn" onClick={clearFilters}>Clear</button> : null}
          </div>
        )}
      </div>

      <div className="rules-list" ref={list}>
        {lab ? (
          <LabCreatureSearch search={searchLab} signedIn={signedIn} onSignIn={onSignIn} levelFilter onSelect={openLab} current={open?.lab?.id} autoFocus={!isPhone()} />
        ) : isIdle ? (
          <p className="rules-note">{words ? 'Type one more letter to search.' : 'Type a name, or pick a type.'}</p>
        ) : (
          <Results found={found} words={words} filters={filters} crossed={crossed} current={openKey} onOpen={openEntry} onClear={clearFilters} />
        )}
      </div>

      <div className="rules-entry" ref={pane} tabIndex={-1} role="region" aria-label={isIdle && !open ? 'Browse' : 'Entry'}>
        {open ? <button type="button" className="to-results" onClick={showResults}>‹ Results</button> : null}
        <EntryLinksProvider value={links}>
          {open?.lab ? labEntry(open.lab, openEntry)
            : open?.entry ? <Entry entry={open.entry} stack={open.stack} onStackUsed={() => setOpen((o) => o && { ...o, stack: null })} onOpen={openEntry} />
            : open?.problem === 'gone' ? <p className="rules-note" role="alert">That entry isn’t here any more.</p>
            : open?.problem ? <p className="rules-note" role="alert">{tooMany ? TOO_MANY : 'Couldn’t load this entry.'} <button type="button" className="text-btn" onClick={() => setOpen({ ...open, problem: null })}>Try again</button></p>
            : open ? <p className="rules-note" role="status">Loading…</p>
            : lab ? (signedIn ? <p className="rules-note">Choose one of your Monster Lab creatures.</p> : null)
            : !isIdle ? <p className="rules-note">Choose a result to read it here.</p>
            : <Browse groups={groups} counts={idle} lab={!!searchLab} onPick={(name) => change({ ...EMPTY, types: [name] })} onLab={() => change({ ...EMPTY, lab: true })} />}
        </EntryLinksProvider>
      </div>
    </div>
  )
}

// The start: every type, and how many of each.
function Browse({ groups, counts, lab, onPick, onLab }) {
  return (
    <div className="browse">
      <p>Look up creatures, items, spells, feats, conditions and more from Pathfinder Second Edition. No account needed.</p>
      <div className="browse-types">
        {groups.map((g) => {
          const n = countOf(counts, g)
          return (
            <button key={g.name} type="button" onClick={() => onPick(g.name)}>
              {g.name}<small>{[n == null ? null : count(n), g.about].filter((x) => x != null).join(' · ')}</small>
            </button>
          )
        })}
        {lab ? <button type="button" onClick={onLab}>Monster Lab<small>creatures you made</small></button> : null}
      </div>
    </div>
  )
}

function Results({ found, words, filters, crossed, current, onOpen, onClear }) {
  const { results, total, loading, failed, more } = found
  const tooMany = useTooMany()
  const rows = useRef(null)
  const shown = results.length
  const leveled = filters.levelMin !== '' || filters.levelMax !== ''
  const what = words ? `“${words}”` : filters.types.join(' or ')
  // The last page takes the "Show 50 more" button with it, so its first row gets the focus.
  const wanted = useRef(null)
  useEffect(() => {
    if (wanted.current == null || more === 'loading') return
    if (!found.hasMore && document.activeElement === document.body) rows.current?.children[wanted.current]?.querySelector('button').focus({ preventScroll: true })
    wanted.current = null
  }, [more, shown, found.hasMore])

  return (
    <>
      <p className="rules-note" role="status">
        {crossed ? crossed
          : loading ? 'Searching…'
          : failed ? (tooMany ? TOO_MANY : 'The search didn’t answer.')
          : shown ? `${count(total)} ${total === 1 ? 'result' : 'results'}.${leveled ? ' Entries with no level are left out.' : ''}`
          : hasFilters(filters) ? `Nothing matches${what ? ` ${what} with` : ''} these filters.`
          : `Nothing matches ${what}${words && filters.types.length ? ` in ${filters.types.join(' or ')}` : ''}.`}
        {!crossed && !loading && !failed && !shown && words && !hasFilters(filters) && !filters.types.length ? <span className="rules-hint">Check the spelling. Chapters of rules text, such as flanking, aren’t here yet.</span> : null}
      </p>
      {failed && !loading ? <button type="button" className="text-btn" onClick={found.retry}>Try again</button> : null}
      {!shown && !failed && !loading && !crossed && hasFilters(filters) ? <button type="button" className="text-btn" onClick={onClear}>Clear the filters</button> : null}
      <ul className="results" ref={rows} aria-label="Results">
        {results.map((r, i) => <Result key={entryKey(found.found[i])} row={r} current={current} onOpen={onOpen} />)}
      </ul>
      {found.hasMore ? (
        <button type="button" className="show-more" aria-disabled={more === 'loading' || loading} onClick={() => { wanted.current = shown; found.loadMore() }}>
          {more === 'loading' ? 'Loading…' : more === 'failed' ? 'Couldn’t load more. Try again' : `Show ${Math.min(PAGE, total - shown)} more`}
        </button>
      ) : null}
    </>
  )
}

// One result. The other edition is a button of its own: the line itself with a mouse, and on
// touch the right edge of the row, so a tap on the words opens the half on top. Two or more get
// a named line each there too.
function Result({ row, current, onOpen }) {
  const others = partners(row)
  const isOpen = (r) => entryKey(r) === current
  const named = (r) => `${r.name} (${r.edition})`
  const mark = (r) => (isOpen(r) ? <span className="result-mark"> · open</span> : null)
  return (
    <li className={`result${[row, ...others].some(isOpen) ? ' is-current' : ''}${others.length > 1 ? ' has-many' : ''}`}>
      <button type="button" className="result-open" aria-current={isOpen(row) || undefined} data-testid="search-result" data-name={row.name} data-id={entryKey(row)} onClick={() => onOpen(row)}>
        <span className="result-top"><b>{row.name}{mark(row)}</b> <span>{kindAndLevel(row)}</span></span>
        {row.matched_variant && row.matched_variant !== row.name ? <span className="result-variant">{row.matched_variant}</span> : null}
        <span className="result-meta">{[capitalize(row.edition), priceText(row), (row.traits || []).slice(0, 4).join(', '), row.source].filter(Boolean).join(' · ')}</span>
        {others.length === 1 && others.map((o) => <span key={entryKey(o)} className="result-other" aria-hidden="true">↔ {named(o)}{mark(o)}</span>)}
      </button>
      {others.length ? (
        <span className="result-others">
          {others.map((o) => (
            <button key={entryKey(o)} type="button" aria-label={`Open ${named(o)}`} aria-current={isOpen(o) || undefined} data-testid="search-result-alternate" data-id={entryKey(o)} onClick={() => onOpen(o)}>
              ↔<span> {named(o)}{mark(o)}</span>
            </button>
          ))}
        </span>
      ) : null}
    </li>
  )
}
