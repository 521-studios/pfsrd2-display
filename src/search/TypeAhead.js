import React, { useState, useEffect, useId, useMemo, useRef } from 'react'
import PropTypes from 'prop-types'
import { SAVE_NAMES } from '../shared/pf2e'
import { entryKey } from '../shared/entryKey'

// levelText is a row's level, or "min–max" for an item whose variants span levels
// (d1jr, data-api #109); a word joiner keeps the range on one line. '' when none.
function levelText(r) {
  const lo = r.level_min ?? r.level
  if (r.level_max != null && lo != null && r.level_max !== lo) return `${lo}–\u2060${r.level_max}`
  return r.level != null ? String(r.level) : ''
}

// saveText is an affliction row's save as the books print it, "DC 19 Fortitude"; '' with no save DC
// (Midnight Milk, curses with no save). The search sends save_type short ("Fort").
function saveText(r) {
  const dc = r.save_dc ?? r.attrs?.save_dc
  if (dc == null) return ''
  const t = r.save_type ?? r.attrs?.save_type
  return `DC\u00a0${dc}${t ? `\u00a0${SAVE_NAMES[t] ?? t}` : ''}`
}

// priceText is a row's price, or "min–max" for an item priced per variant; '' when none.
// A price never breaks across lines (no-break spaces, a word joiner after the dash),
// so a wrap moves it whole instead of stranding "gp" or "2,500 gp".
function priceText(r) {
  return rawPrice(r).replace(/ /g, '\u00a0').replace(/–/g, '–\u2060')
}

function rawPrice(r) {
  const p = r.price ?? r.attrs?.price
  if (p) return p
  if (!r.price_min) return ''
  const lo = r.price_min
  const hi = r.price_max
  if (!hi || hi === lo) return lo
  const unit = (t) => t.slice(t.lastIndexOf(' ') + 1)
  // "340 gp"–"2,500 gp" reads "340–2,500 gp"; mixed units keep both.
  return unit(lo) === unit(hi) && lo.includes(' ') ? `${lo.slice(0, lo.lastIndexOf(' '))}–${hi}` : `${lo}–${hi}`
}

// A row with both editions, led by the one asked for (nj4bp). The API leads with the
// remastered one; an entry with a single edition stays as it is.
export function ledBy(r, edition) {
  if (!edition || r.alternate?.edition !== edition) return r
  const { alternate, ...other } = r
  return { ...alternate, alternate: other }
}

const EDITIONS = [['remastered', 'Remastered'], ['legacy', 'Legacy']]

// TypeAhead is the shared type-ahead behind CreatureSearch and ItemSearch — both
// search the same suggest endpoint and get the same result shape ({entry_id, game_id,
// name, type, level, edition, alternate?}), so they differ only in BEM block name, test
// ids, and placeholder. Not exported; use the presets.
//
// The library owns the timing (debounce + a monotonic stale-response guard); the
// CONSUMER owns the data via `search(query, filters) => Promise<results[]>` (auth,
// URL, which types). This is the one correct copy of the tricky async-ordering
// logic. `filters` (optional) is an opaque object forwarded to search and, via its
// serialization, re-runs the query when a filter changes; `filterBar` renders
// above the input (both supplied by the CreatureSearch/ItemSearch presets).

export default function TypeAhead({
  search,
  onSelect,
  placeholder,
  block,
  inputTestId,
  resultTestId,
  minChars = 2,
  debounceMs = 250,
  filters,
  filterBar,
  ariaLabel,
  inputId,
  clearOnSelect = false,
  autoFocus = true,
  current,
  emptyText,
  resetKey,
  edition,
  onEditionChange,
}) {
  const [query, setQuery] = useState('')
  const [found, setResults] = useState([])
  const results = useMemo(() => found.map((r) => ledBy(r, edition)), [found, edition])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  // Keyboard highlight (listbox semantics): -1 = none. New results reset it.
  const [active, setActive] = useState(-1)
  const listId = useId()
  // A new resetKey drops the rows at once (in this render, not after the effect),
  // keeping what's typed. It doesn't search again by itself: change `filters` with it
  // (LabCreatureSearch's scope is in both).
  const [shownKey, setShownKey] = useState(resetKey)
  if (resetKey !== shownKey) {
    setShownKey(resetKey)
    setResults([])
  }
  useEffect(() => setActive(-1), [results])
  // Only the newest in-flight search may commit, so a slow early request can't
  // overwrite a fast later one (out-of-order races).
  const seq = useRef(0)
  // Hold the latest `search` in a ref so an unmemoized callback prop doesn't
  // re-run the effect (re-arming the debounce) on every consumer render.
  const searchRef = useRef(search)
  useEffect(() => {
    searchRef.current = search
  }, [search])
  // Filters flow to search(query, filters) as the 2nd arg. A ref carries the
  // latest value into the fetch; a serialized key drives re-search when a filter
  // changes (so narrowing by trait/category re-queries the current text).
  const filtersRef = useRef(filters)
  useEffect(() => {
    filtersRef.current = filters
  }, [filters])
  const filtersKey = filters ? JSON.stringify(filters) : ''
  // Any active filter (a non-empty chip array, or a chosen category/subcategory)
  // lets the search run on an empty/short query, so picking a filter populates the
  // list without typing — the API returns matches for a filter-only query.
  const hasActiveFilter =
    !!filters &&
    Object.values(filters).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))

  useEffect(() => {
    // Bump the token BEFORE the early-return: shortening the query below minChars
    // must also invalidate any in-flight fetch, else its stale response would
    // commit results for a query the input no longer shows.
    const mine = ++seq.current
    setFailed(false)
    if (query.length < minChars && !hasActiveFilter) {
      setResults([])
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const data = await searchRef.current(query, filtersRef.current)
        // An error body or a web page isn't an empty list.
        if (!Array.isArray(data)) throw new TypeError('search() must resolve to an array')
        if (mine === seq.current) setResults(data)
      } catch {
        if (mine === seq.current) {
          setResults([])
          setFailed(true)
        }
      } finally {
        if (mine === seq.current) setLoading(false)
      }
    }, debounceMs)
    return () => clearTimeout(timer) // a new keystroke cancels the pending fetch
  }, [query, minChars, debounceMs, filtersKey, hasActiveFilter])

  // clearOnSelect: empty the box after a pick, for consumers that add several
  // results in a row. With a filter active the filter-only browse list refills.
  // An already-empty box keeps its list: nothing would refill it.
  const pick = (r) => {
    onSelect(r)
    if (clearOnSelect && query) {
      setQuery('')
      setResults([])
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault()
      pick(results[active])
    } else if (e.key === 'Escape' && query) {
      e.preventDefault()
      setQuery('')
    }
  }

  return (
    <div className={block}>
      {/* l3lt: the box comes first in the DOM, so Tab reaches it before the filters
          (it was filters-first, which consumers reordered only visually: WCAG 2.4.3).
          Then filters, then results (whose "↔ legacy" buttons are tab stops): a
          consumer that shows them in another order should keep DOM order instead. */}
      <input
        type="text"
        id={inputId}
        aria-label={ariaLabel}
        className={`${block}__input`}
        placeholder={placeholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        data-testid={inputTestId}
        autoFocus={autoFocus}
      />
      {onEditionChange && (
        <div className="EditionToggle" role="group" aria-label="Edition shown first">
          {EDITIONS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="EditionToggle__option"
              aria-pressed={edition === value}
              data-testid={`edition-${value}`}
              onClick={() => onEditionChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {filterBar}
      <div className={`${block}__results`} role="listbox" id={listId}>
        {loading && <div className={`${block}__status`} role="status">Searching…</div>}
        {!loading && (query.length >= minChars || hasActiveFilter) && results.length === 0 && (
          <div className={`${block}__status`} role="status">{failed ? 'The search didn’t load. Type to try again.' : (query === '' && emptyText) || 'No results'}</div>
        )}
        {/* Announces the list opening to screen readers; not shown. */}
        <div role="status" style={SR_ONLY}>
          {!loading && results.length > 0 ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : ''}
        </div>
        {results.map((r, i) => (
          <TypeAheadResult
            key={entryKey(r)}
            id={`${listId}-${i}`}
            selected={i === active}
            current={current != null && entryKey(r) === current}
            onHover={() => setActive(i)}
            result={r}
            onSelect={pick}
            block={block}
            resultTestId={resultTestId}
          />
        ))}
      </div>
    </div>
  )
}

const SR_ONLY = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
}

function TypeAheadResult({ id, selected, current, onHover, result, onSelect, block, resultTestId }) {
  const ref = useRef(null)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  return (
    <div
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      aria-current={current || undefined}
      onMouseEnter={onHover}
      className={`${block}__result${current ? ` ${block}__result--current` : ''}`}
      data-testid={resultTestId}
      data-name={result.name}
      onClick={() => onSelect(result)}
    >
      <div className={`${block}__name`}>
        {result.name}
        {current && <span className={`${block}__open`}> · open</span>}
      </div>
      <div className={`${block}__meta`}>
        {result.type}
        {levelText(result) ? ` · Lvl\u00a0${levelText(result)}` : ''}
        {result.edition ? ` · ${result.edition}` : ''}
        {/* agle: a poison, disease or curse row's save (data-api #110). */}
        {saveText(result) ? ` · ${saveText(result)}` : ''}
        {/* gql1.11: an item row's price, when the search returns one: top-level on
            suggest/unified rows (data-api #107), under attrs on /search rows.
            zy2l: an item priced per variant gets its range (data-api #108). */}
        {priceText(result) ? ` · ${priceText(result)}` : ''}
      </div>
      {result.alternate && (
        // A real button so keyboard users can Tab to the other edition; the
        // listbox's arrow keys still move between rows only.
        <button
          type="button"
          className={`${block}__alternate`}
          data-testid={`${resultTestId}-alternate`}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(result.alternate)
          }}
        >
          ↔ {result.alternate.name} ({result.alternate.edition})
        </button>
      )}
    </div>
  )
}

const resultShape = PropTypes.shape({
  entry_id: PropTypes.string,
  game_id: PropTypes.string,
  name: PropTypes.string,
  type: PropTypes.string,
  level: PropTypes.number,
  edition: PropTypes.string,
  price: PropTypes.string,
  attrs: PropTypes.shape({ price: PropTypes.string }),
})

TypeAhead.propTypes = {
  // search(query, filters) -> Promise<result[]>. Consumer-owned (auth, URL, types).
  // Reject (or resolve to anything but an array) and the list says the search didn't load.
  search: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  block: PropTypes.string.isRequired, // BEM block, e.g. "CreatureSearch"
  inputTestId: PropTypes.string,
  resultTestId: PropTypes.string,
  minChars: PropTypes.number,
  debounceMs: PropTypes.number,
  filters: PropTypes.object, // opaque; forwarded to search + re-runs on change
  filterBar: PropTypes.node, // filter UI rendered after the input (l3lt), above the results
  ariaLabel: PropTypes.string, // accessible name for the input
  inputId: PropTypes.string, // id for the input, so a consumer <label htmlFor> can name it
  clearOnSelect: PropTypes.bool, // empty query + results after a pick
  autoFocus: PropTypes.bool, // default true; false keeps phone keyboards down on mount
  resetKey: PropTypes.any, // on change, the rows go at once and the query stays; pair with a filters change
  emptyText: PropTypes.string, // said instead of "No results" when nothing is typed
  current: PropTypes.string, // fm8k: entryKey of the entry open beside the list; its row is marked
  // nj4bp: which edition leads a row that has both. Omit both props and rows stay as the API sends them.
  edition: PropTypes.oneOf(['remastered', 'legacy']),
  onEditionChange: PropTypes.func, // (edition) => void; draws the Remastered / Legacy toggle
}

TypeAheadResult.propTypes = {
  id: PropTypes.string.isRequired,
  selected: PropTypes.bool.isRequired,
  onHover: PropTypes.func.isRequired,
  result: PropTypes.shape({
    entry_id: PropTypes.string,
    game_id: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
    level: PropTypes.number,
    edition: PropTypes.string,
    alternate: resultShape,
  }).isRequired,
  onSelect: PropTypes.func.isRequired,
  block: PropTypes.string.isRequired,
  resultTestId: PropTypes.string,
}
