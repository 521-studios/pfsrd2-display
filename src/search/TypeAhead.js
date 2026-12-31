import React, { useState, useEffect, useId, useRef } from 'react'
import PropTypes from 'prop-types'
import { SAVE_NAMES } from '../shared/pf2e'
import { entryKey } from '../shared/entryKey'
import { EditionToggle, partners, promote } from './editions'
import useRulesSearch from './useRulesSearch'

// levelText is a row's level, or "min–max" for an item whose variants span levels
// (d1jr, data-api #109); a word joiner keeps the range on one line. '' when none.
export function levelText(r) {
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
export function priceText(r) {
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

// TypeAhead is the shared type-ahead behind CreatureSearch and ItemSearch — both
// search the same suggest endpoint and get the same result shape ({entry_id, game_id,
// name, type, level, edition, alternate?}), so they differ only in BEM block name, test
// ids, and placeholder. Not exported; use the presets.
//
// The library owns the timing (useRulesSearch); the
// CONSUMER owns the data via `search(query, filters) => Promise<results[]>` (auth,
// URL, which types). `filters` (optional) is an opaque object forwarded to search and, via its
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
  besideEdition,
}) {
  const { query, setQuery, found, results, asked, loading, failed, clear } = useRulesSearch({ search, filters, edition, minChars, debounceMs, resetKey })
  // Keyboard highlight (listbox semantics): -1 = none. New results reset it.
  const [active, setActive] = useState(-1)
  const listId = useId()
  useEffect(() => setActive(-1), [found]) // not on a swap: the keyboard stays on the same pair
  // clearOnSelect: empty the box after a pick, for consumers that add several
  // results in a row. With a filter active the filter-only browse list refills.
  // An already-empty box keeps its list: nothing would refill it.
  const pick = (r) => {
    onSelect(r)
    if (clearOnSelect && query) {
      clear()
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
    <div className={`${block}${onEditionChange ? ` ${block}--editions` : ''}`}>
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
        <div className={`${block}__edition`}>
          {besideEdition}
          <EditionToggle edition={edition} onChange={onEditionChange} />
        </div>
      )}
      {filterBar}
      <div className={`${block}__results`} role="listbox" id={listId}>
        {loading && <div className={`${block}__status`} role="status">Searching…</div>}
        {!loading && asked && results.length === 0 && (
          <div className={`${block}__status`} role="status">{failed ? 'The search didn’t load. Type to try again.' : (query === '' && emptyText) || 'No results'}</div>
        )}
        {/* Announces the list opening to screen readers; not shown. */}
        <div role="status" style={SR_ONLY}>
          {!loading && results.length > 0 ? `${results.length} ${results.length === 1 ? 'result' : 'results'}` : ''}
        </div>
        {results.map((r, i) => (
          <TypeAheadResult
            key={entryKey(found[i])} // the same row, whichever edition leads
            id={`${listId}-${i}`}
            selected={i === active}
            current={current}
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
  const isOpen = (r) => current != null && !!r && entryKey(r) === current
  const open = <span className={`${block}__open`}> · open</span>
  const marked = [result, ...partners(result)].some(isOpen)
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  return (
    <div
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      aria-current={marked || undefined}
      onMouseEnter={onHover}
      className={`${block}__result${marked ? ` ${block}__result--current` : ''}`}
      data-testid={resultTestId}
      data-name={result.name}
      onClick={() => onSelect(result)}
    >
      <div className={`${block}__name`}>
        {result.name}
        {isOpen(result) && open}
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
      {partners(result).map((half) => (
        // A real button so keyboard users can Tab to the other edition; the
        // listbox's arrow keys still move between rows only.
        <button
          key={entryKey(half)}
          type="button"
          className={`${block}__alternate`}
          data-testid={`${resultTestId}-alternate`}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(promote(result, half)) // it carries the other half too
          }}
        >
          ↔ {half.name} ({half.edition}){isOpen(half) && open}
        </button>
      ))}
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
  besideEdition: PropTypes.node, // drawn before the toggle, on its row (a phone's Filters button)
}

TypeAheadResult.propTypes = {
  current: PropTypes.string,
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
    alternates: PropTypes.arrayOf(resultShape),
  }).isRequired,
  onSelect: PropTypes.func.isRequired,
  block: PropTypes.string.isRequired,
  resultTestId: PropTypes.string,
}
