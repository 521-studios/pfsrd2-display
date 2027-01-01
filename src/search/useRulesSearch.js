import { useEffect, useMemo, useRef, useState } from 'react'
import { leadFor } from './editions'

// The state behind every rules search (rkqgy; 521-architect rules-search.md section 3): the wait
// after typing, dropping late answers, filters, the next page, and which edition leads. The
// dropdown (TypeAhead) and a page of cards share it.
//
// The app owns the data: `search(query, filters)` resolves to an array, all there is. With
// `limit` it's `search(query, filters, { limit, offset, counts })` and may resolve to
// { results, total, counts }. `counts` is passed on as given, with the first page only: one
// group of types per button (the API's keys), as adding types up counts a pair twice.
export default function useRulesSearch({ search, filters, edition, limit, counts: wantCounts, minChars = 2, debounceMs = 250, resetKey, initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery)
  const [tries, setTries] = useState(0)
  const [found, setFound] = useState({ rows: [] })
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [more, setMore] = useState('') // the next page: '', 'loading' or 'failed'
  // A new resetKey drops the rows at once (in this render, not after the effect),
  // keeping what's typed. It doesn't search again by itself: change `filters` with it
  // (LabCreatureSearch's scope is in both).
  const [shownKey, setShownKey] = useState(resetKey)
  if (resetKey !== shownKey) {
    setShownKey(resetKey)
    setFound({ rows: [] })
  }
  // Only the newest search may commit, so a slow early answer can't overwrite a later one.
  const seq = useRef(0)
  // The page on its way. A new query, filter or resetKey forgets it, so it's dropped when it comes.
  const paging = useRef(null)
  // The latest props and state, so an unmemoized `search` doesn't re-run the effect on every
  // render, and a loadMore kept from an earlier render (a scroll listener) asks for the right page.
  const latest = useRef()
  useEffect(() => {
    latest.current = { search, filters, query, found, loading }
  })
  const dropPage = () => {
    paging.current = null
    setMore('')
  }
  useEffect(dropPage, [resetKey])
  const long = query.trim().length >= minChars // a space is no letter
  const filtersKey = filters ? JSON.stringify(filters) : ''
  const countsKey = JSON.stringify(wantCounts)
  // An active filter lets the search run on an empty or short query.
  const hasActiveFilter =
    !!filters &&
    Object.values(filters).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))

  const ask = async (offset) => {
    const { search: run, filters: f, query: q } = latest.current
    const data = await (limit ? run(q, f, { limit, offset, counts: offset ? undefined : wantCounts }) : run(q, f))
    const rows = Array.isArray(data) ? data : data?.results
    // An error body or a web page isn't an empty list.
    if (!Array.isArray(rows)) throw new TypeError('search() must resolve to an array or { results }')
    return Array.isArray(data) ? { rows } : { rows, total: data.total, counts: data.counts }
  }

  useEffect(() => {
    // Bump the token BEFORE the early return: shortening the query below minChars must
    // also drop any search in flight.
    const mine = ++seq.current
    setFailed(false)
    dropPage()
    if (!long && !hasActiveFilter) {
      setFound({ rows: [] })
      setLoading(false)
      return
    }
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const page = await ask(0)
        if (mine === seq.current) setFound(page)
      } catch {
        if (mine === seq.current) {
          setFound({ rows: [] })
          setFailed(true)
        }
      } finally {
        if (mine === seq.current) setLoading(false)
      }
    }, debounceMs)
    return () => clearTimeout(timer) // a new keystroke cancels the pending search
  }, [query, minChars, debounceMs, filtersKey, hasActiveFilter, limit, countsKey, tries]) // eslint-disable-line react-hooks/exhaustive-deps

  const hasMore = found.total > found.rows.length
  const loadMore = async () => {
    const { found: now, loading: searching } = latest.current
    const offset = now.rows.length
    // While a new search is on its way the rows are the old query's, so they get no next page.
    if (!(now.total > offset) || searching || paging.current) return
    const mine = (paging.current = {})
    setMore('loading')
    try {
      const page = await ask(offset)
      if (mine !== paging.current) return
      // An empty page is the end, whatever the total said. A page asked for twice is added once.
      setFound((f) => (f.rows.length !== offset ? f : { ...f, rows: [...f.rows, ...page.rows], total: page.rows.length ? page.total : offset }))
      setMore('')
    } catch {
      if (mine === paging.current) setMore('failed') // the rows so far stay
    } finally {
      if (mine === paging.current) paging.current = null
    }
  }

  const results = useMemo(() => found.rows.map((r) => leadFor(r, edition, filters)), [found, edition, filtersKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return {
    query,
    setQuery,
    results, // in the order to show, each led by `edition`
    found: found.rows, // the same results as the API sent them: key a row by found[i]
    total: found.total, // undefined when search() returned a plain array
    counts: found.counts,
    asked: long || hasActiveFilter, // so no results means nothing matched
    loading,
    failed,
    retry: () => setTries((n) => n + 1), // the same search again
    hasMore,
    loadMore,
    more,
    clear: () => {
      if (!query) return // nothing would search again, so what's listed stays
      setQuery('')
      setFound({ rows: [] })
    },
  }
}
