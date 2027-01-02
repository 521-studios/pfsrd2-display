import React, { useState, useEffect, useRef, useCallback, useId, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CreatureStatBlock,
  ItemCard,
  AfflictionStatBlock,
  ConditionCard,
  DisplayProvider,
  HazardStatBlock,
  SpellCard,
  SkillCard,
  EntryCard,
  EntryLicence,
  LicenceContext,
  TemplatePicker,
  ItemSlotPicker,
  listTemplates,
  applyTemplate,
  mergePatches,
  appliedTemplates as buildAppliedTemplates,
  fetchEligible,
  applyItemEffect,
  mergeItemPatches,
  customizedItem,
  entryKey,
} from '../src/index.js'
import Markdown from '../src/shared/Markdown'
import { BrandBand } from '@521studios/access'
import '@521studios/access/header.css'
import '@521studios/access/colors.css'
import { showsLab, useSeen } from './seen.js'
import * as auth from './auth.js'
import { togglePick, howMany, isFull, onlyOne, optionName, pickedOptions, withAnswer } from './picks.js'
import { picksWithout, placeFor, replay, withPicks } from './stack.js'
import OptionWords from './OptionWords.jsx'
import RulesSearch from './RulesSearch.jsx'
import TooMany from './TooMany.jsx'
import { apiFetch, TOO_MANY, useTooMany } from './apiFetch.js'
import { CREATURES, ITEMS, openInAddress } from './rulesSearch.js'
import '../styles/index.css'

const API = '/api/pfsrd2'
// Consumer-owned GET for the library's `get` seam (applyTemplate/listTemplates):
// returns the parsed JSON for an /api/pfsrd2 path, or null on a non-OK response.
const fetchJson = (path) => apiFetch(`${API}${path}`).then((r) => (r.ok ? r.json() : null))

// Why an entry didn't load.
const Why = ({ of }) => (useTooMany() ? TOO_MANY : of)

// The page that lists every 521 app's licences. Staging only until it's on in production (9z7eo), where it's a 404.
const LICENSES_URL = /\.staging\./.test(window.location.hostname) ? 'https://auth.staging.521studios.com/licenses' : null
const LICENCE = { get: fetchJson, licensesUrl: LICENSES_URL }
// `added`: the licences of what was put on it here, templates or runes, until the apply routes send `other_licenses`.
const Licence = ({ data, added = [] }) => {
  const of = added.length && !data.other_licenses ? { ...data, other_licenses: added } : data
  return <ErrorBoundary><EntryLicence data={of} {...LICENCE} /></ErrorBoundary>
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('RENDER ERROR:', error.message, error.stack) }
  render() {
    if (this.state.error) {
      return (
        <div style={{ color: 'var(--error)', padding: 16, fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
          <strong>Render Error:</strong>{'\n'}{this.state.error.message}{'\n'}{this.state.error.stack}
        </div>
      )
    }
    return this.props.children
  }
}

// CloudFront OAC with Lambda Function URLs requires the client to supply
// x-amz-content-sha256 for POSTs (CloudFront does not compute it).
async function sha256Hex(body) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body))))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// signedPost is the `post(path, body)` seam for the item-apply flow: OAC needs the
// client to supply x-amz-content-sha256 for POSTs. Returns the raw Response so the
// library helper (applyItemEffect) can read status + body on a boundary refusal.
async function signedPost(path, body) {
  return apiFetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-amz-content-sha256': await sha256Hex(body) },
    body,
  })
}

// A refusal throws the API's own reason.
async function signedApplyPost(body) {
  const res = await signedPost('/templates/apply', body)
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `apply failed: ${res.status}`)
  return res
}

// One stack entry applied to a creature. Its own full entry is fetched once.
async function applyEntry(creature, { template, selections, templateData }) {
  const applied = await applyTemplate({
    post: signedApplyPost,
    get: templateData ? null : fetchJson,
    creature,
    templateGameId: entryKey(template),
    selections,
  })
  return { ...applied, templateData: templateData || applied.templateData }
}

// --- Everything but creatures and items ---
// Fetches the entry whole and draws the card for its game-obj. These types exist only at
// schema 1.0, so the fetch names no version. A kind with no card of its own gets the plain one.
const RULE_CARDS = {
  Conditions: ConditionCard, Spells: SpellCard, Rituals: SpellCard, Skills: SkillCard,
  Hazards: HazardStatBlock, WeatherHazards: HazardStatBlock, Curses: AfflictionStatBlock, Diseases: AfflictionStatBlock,
}

function RulesDetail({ entry }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    setData(null)
    setError(null)
    if (!entry) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await apiFetch(`${API}/entries/${entryKey(entry)}/full`)
        if (!res.ok) throw new Error(`Could not load ${entry.name} (${res.status}).`)
        const full = await res.json()
        if (!cancelled) setData(full.entry ? full.entry : full)
      } catch (e) {
        if (!cancelled) setError(String(e.message || e))
      }
    })()
    return () => { cancelled = true }
  }, [entry])

  const Card = data && (RULE_CARDS[data['game-obj']] || EntryCard)
  return (
    <div className="detail-panel">
      {error ? <div role="alert"><Why of={error} /></div> : null}
      {!data && !error ? <div style={styles.status}>Loading...</div> : null}
      {data ? (
        <>
          <div style={styles.itemBar}><ShareLink key={entryKey(entry)} /></div>
          <div style={styles.statBlock} data-testid="stat-block">
            <ErrorBoundary key={entryKey(entry)}>
              {/* get: linked conditions, spells and skills open in place, as on a stat block. */}
              <DisplayProvider value={{ get: fetchJson, edition: data.edition }}><Card data={data} get={fetchJson} /></DisplayProvider>
              <Licence data={data} />
            </ErrorBoundary>
          </div>
        </>
      ) : null}
    </div>
  )
}

// --- Monster Lab ---
// Reference wiring for LabCreatureSearch (h1hn.20.5; 521-architect
// lab-creatures-elsewhere.md): the Lab API is on this origin at /api/ml. The token
// rides in X-Access-Token, since CloudFront OAC overwrites Authorization.
const ML = '/api/ml'
const labFetch = (path, user) => apiFetch(`${ML}${path}`, { headers: user ? { 'X-Access-Token': user.access_token } : {} })

const searchLab = async (user, query, { scope, levelMin, levelMax }) => {
  const params = new URLSearchParams({ q: query, scope, limit: '50' })
  if (levelMin) params.set('level_min', levelMin)
  if (levelMax) params.set('level_max', levelMax)
  const res = await labFetch(`/search?${params}`, user)
  if (!res.ok) throw new Error(`Monster Lab search failed (${res.status})`)
  return (await res.json()).creatures
}

// A Lab creature is its own, not the book's: say so, and name what it started from.
function labSource(creature, base) {
  const from = base ? `based on ${base.name}${base.source ? ` (${base.source}${base.source_page ? ` pg. ${base.source_page}` : ''})` : ''}` : ''
  if (creature.author_name) return `Shared by ${creature.author_name}${from ? `, ${from}` : ''}, changed in Monster Lab`
  return `Monster Lab creature${from ? `, ${from}` : ''}`
}

// The pick's /ref is a pfsrd2 creature: a changed one carries the finished block in
// `json`, an unchanged one is just the published creature's ids and version.
function LabDetail({ creature, user, onLoadMonster }) {
  // Read at fetch time, not a dependency: a silent renewal replaces the user every 15
  // minutes, and that shouldn't blank and refetch the open block.
  const userNow = useRef(user)
  userNow.current = user
  const [block, setBlock] = useState(null)
  const [base, setBase] = useState(null) // the published creature it started from
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    setBlock(null)
    setBase(null)
    setError(null)
    if (!creature) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await labFetch(`/creatures/${encodeURIComponent(creature.id)}/ref`, userNow.current)
        if (res.status === 503) throw Object.assign(new Error(`${creature.name} is being rebuilt. Try again in a moment.`), { retry: true })
        if (res.status === 409) throw new Error(`${creature.name} has no finished stat block yet.`)
        if (!res.ok) throw new Error(`Could not load ${creature.name} (${res.status}).`)
        const ref = await res.json()
        let data = ref.json
        if (!data) {
          const params = new URLSearchParams(ref.version ? { version: ref.version } : {})
          const full = await apiFetch(`${API}/entries/${entryKey(ref)}/full?${params}`)
          if (!full.ok) throw new Error(`Could not load ${creature.name} (${full.status}).`)
          data = await full.json()
        }
        if (cancelled) return
        setBlock(data)
        // The base only feeds the "based on" line, so a failure here leaves the block up.
        const baseId = entryKey(ref.base) || entryKey(ref)
        if (baseId) {
          try {
            const res = await apiFetch(`${API}/entries/${baseId}`)
            const entry = res.ok ? (await res.json()).entry : null
            if (!cancelled && entry) setBase(entry)
          } catch {}
        }
      } catch (e) {
        if (!cancelled) setError(e)
      }
    })()
    return () => { cancelled = true }
  }, [creature, attempt, !!user]) // eslint-disable-line react-hooks/exhaustive-deps -- a reload has the creature before the sign-in

  return (
    <div className="detail-panel">
      {error ? (
        <div role="alert" style={styles.status}>
          <Why of={error.message} />{' '}
          {error.retry ? <button type="button" className="mode-btn" style={styles.modeBtn} onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
        </div>
      ) : !block ? (
        <div style={styles.status}>Loading...</div>
      ) : (
        <div style={styles.statBlock} data-testid="stat-block">
          <ErrorBoundary>
            {/* Its other-edition link would open the published creature, not this one. */}
            <CreatureStatBlock data={{ ...block, alternate_link: undefined }} onLoadMonster={onLoadMonster} get={fetchJson} imageBaseUrl={`${API}/images`} />
          </ErrorBoundary>
          <div className="Monster__source" data-testid="lab-source">{labSource(creature, base)}</div>
          <Licence data={block} />
        </div>
      )}
    </div>
  )
}

// ItemDetail renders the selected item and — behind a "Customize" toggle — the
// reference wiring for the library's ItemSlotPicker: fetch what can be applied
// (fetchEligible), chain applies onto the in-progress item (applyItemEffect via the
// signed POST), name the result, and render it through ItemCard with change-
// highlighting (mergeItemPatches → patches). Consumers copy this pattern.
// What's been put on it is kept with this step of the history, so Back from a link and a
// reload still have it. Mounted once per item (its key).
function ItemDetail({ item }) {
  const [kept] = useState(() => window.history.state?.custom || {})
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [variant, setVariant] = useState(kept.variant ?? -1)
  const [customizing, setCustomizing] = useState(false)
  const [eligibility, setEligibility] = useState(null)
  const [stack, setStack] = useState(kept.stack || [])
  const [name, setName] = useState(kept.name || '')
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await apiFetch(`${API}/entries/${entryKey(item)}/full`)
        if (!res.ok) throw new Error(`Could not load ${item.name} (${res.status}).`)
        const full = await res.json()
        if (!cancelled) setData(full.entry ? full.entry : full)
      } catch (e) {
        if (!cancelled) setError(String(e.message || e))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [item])

  const startCustomize = useCallback(async () => {
    setCustomizing(true)
    setError(null)
    try {
      // fetchJson resolves to null on a non-OK response (it doesn't throw), so guard
      // it explicitly — otherwise the panel would dead-end on eligibility=null.
      const elig = await fetchEligible({ get: fetchJson, itemGameId: entryKey(item) })
      if (!elig) throw new Error('Could not load what can be applied to this item.')
      setEligibility(elig)
    } catch (e) {
      setError(String(e.message || e))
      setCustomizing(false) // restore the Customize button so the GM can retry
    }
  }, [item])

  useEffect(() => {
    if (kept.stack?.length || kept.name) startCustomize()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const keep = () => {
      const { custom: _, ...state } = window.history.state || {}
      try {
        window.history.replaceState(variant >= 0 || stack.length || name ? { ...state, custom: { variant, stack, name } } : state, '')
      } catch (e) { console.warn('Not kept for Back:', e) } // too big for the browser
    }
    keep()
    // Back to a step from before the last change, with this item still open: it's still on.
    const back = () => { if (new URLSearchParams(window.location.search).get('entry') === entryKey(item)) keep() }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [variant, stack, name, item])

  // Chain one effect onto the current item state (base item, or the last result).
  const applyEffect = useCallback(
    async (effectGameId, grade, form, price) => {
      const current = stack.length > 0 ? stack[stack.length - 1].item : data
      // A rune is credited; a spell or a material isn't (521-architect content-ref.md).
      const rune = [...(eligibility?.runes?.fundamental || []), ...(eligibility?.runes?.property || [])].some((c) => entryKey(c) === effectGameId)
      setApplying(true)
      setError(null)
      try {
        const [res, effect] = await Promise.all([applyItemEffect({
          post: signedPost,
          itemGameId: entryKey(item),
          item: current,
          effectGameId,
          grade,
          form,
          price,
        }), rune && fetchJson(`/entries/${effectGameId}/full`).catch(() => null)])
        setStack((s) => [...s, { ...res, license: rune ? (effect?.entry || effect)?.license || {} : null }])
      } catch (e) {
        setError(e.status === 409 ? `Not allowed: ${e.body || 'ineligible'}` : String(e.message || e))
      } finally {
        setApplying(false)
      }
    },
    [stack, data, item, eligibility],
  )

  const searchSpells = useCallback(async (q, { tradition } = {}) => {
    const params = new URLSearchParams({ q, limit: '10', ...(tradition && { tradition }) })
    params.append('type', 'spells')
    const res = await apiFetch(`${API}/search/suggest/unified?${params}`)
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    return res.json()
  }, [])

  const shown = customizedItem(data, stack, name)
  const patches = mergeItemPatches(stack)

  return (
    <div className="detail-panel" data-testid="item-detail">
      {error && <div style={{ color: 'var(--error)' }}><Why of={error} /></div>}
      {data && !customizing && (
        // ak57: its own row, right-aligned like the creature's Copy link row, clear of the title.
        <div style={styles.itemBar}>
          <ShareLink key={entryKey(item)} />
          <button data-testid="customize" className="mode-btn" style={{ ...styles.modeBtn, flex: "none" }} onClick={startCustomize}>
            Customize
          </button>
        </div>
      )}
      {customizing && eligibility && (
        <ItemSlotPicker
          eligibility={eligibility}
          name={name}
          onNameChange={setName}
          stack={stack}
          loading={applying}
          onApply={(candidate, { grade, form, price }) => applyEffect(entryKey(candidate), grade, form, price)}
          onApplySpell={(spell) => applyEffect(entryKey(spell))}
          onRemoveLast={() => setStack((s) => s.slice(0, -1))}
          onClearAll={() => setStack([])}
          searchSpells={searchSpells}
        />
      )}
      {shown && <div style={styles.statBlock}><ItemCard data={shown} patches={patches} variant={variant} onVariantChange={setVariant} /></div>}
      {shown && <Licence key={entryKey(item)} data={shown} added={stack.map((s) => s.license).filter(Boolean)} />}
    </div>
  )
}

// --- Data format picker ---
// ak57: the schema version is a data format, not a rules edition (the stat block's
// own Remastered/Legacy switch is that). It sits quietly under the block, and only
// when the entry has more than one format.
function FormatPicker({ versions, current, onChange }) {
  if (!versions || versions.length <= 1) return null
  return (
    <label style={styles.formatLine}>
      Data format{' '}
      <select className="format-select" style={styles.formatSelect} value={current || ''} onChange={(e) => onChange(e.target.value)}>
        {versions.map((v) => (
          <option key={v.schema_version} value={v.schema_version}>{v.schema_version}</option>
        ))}
      </select>
    </label>
  )
}

// --- Template Bar ---
// Reference wiring for the library's TemplatePicker + listTemplates: the harness
// owns the fetch (a plain GET; applicable_to does the edition filtering
// server-side), the library owns the list pagination, the picker UI, and (via
// onApply -> applyTemplate) the apply + patch merge.
function TemplateBar({ edition, templateStack, onApply, onRemove, onClearAll, error }) {
  const [templates, setTemplates] = useState([])
  const [listFailed, setListFailed] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const get = async (path) => {
          const res = await apiFetch(`${API}${path}`)
          if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
          return res.json()
        }
        setListFailed(false)
        const all = await listTemplates({ get, edition })
        if (!cancelled) setTemplates(all)
      } catch (e) {
        console.error('Failed to load templates:', e)
        if (cancelled) return
        setTemplates([])
        setListFailed(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [edition])

  const handleApply = async (template) => {
    setLoading(true)
    try {
      await onApply(template)
    } catch (e) {
      console.error('Template apply failed:', e)
    }
    setLoading(false)
  }

  return (
    <TemplatePicker
      templates={templates}
      stack={templateStack}
      onApply={handleApply}
      onRemove={onRemove}
      onClearAll={onClearAll}
      loading={loading}
      error={error || (listFailed ? 'Could not load the templates. Reload the page to try again.' : null)}
    />
  )
}

// --- Detail Panel ---

// --- Deep links ---
// Stable URL contract: ?creature=<id>&v=<schema_version>&stack=<b64url>
// where stack encodes [{g: <template id>, s: [SelectionChoice...]}, ...]. Ids are entry
// ids; older links carry game_ids, which the API still takes.
function encodeStack(templateStack) {
  const entries = templateStack.map((e) => {
    const out = { g: entryKey(e.template) }
    if (e.selections && e.selections.length > 0) out.s = e.selections
    return out
  })
  const json = JSON.stringify(entries)
  return btoa(String.fromCharCode(...new TextEncoder().encode(json)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeStack(param) {
  try {
    const b64 = param.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const entries = JSON.parse(new TextDecoder().decode(bytes))
    return Array.isArray(entries) ? entries : []
  } catch {
    return []
  }
}

// v is written only for a format other than the entry's default, so a default link stays clean.
function writeDeepLink(selected, schemaVersion, defaultVersion, templateStack) {
  const params = new URLSearchParams(openInAddress(window.location.search, entryKey(selected), true)) // the search in it stays
  if (schemaVersion && schemaVersion !== defaultVersion) params.set('v', schemaVersion)
  if (templateStack.length > 0) params.set('stack', encodeStack(templateStack))
  window.history.replaceState(window.history.state, '', `?${params}`)
}

function DetailPanel({ selected, onLoadMonster, initialStack, onInitialStackConsumed }) {
  const [originalCreature, setOriginalCreature] = useState(null)
  const [versions, setVersions] = useState([])
  const [schemaVersion, setSchemaVersion] = useState(null)
  const [defaultVersion, setDefaultVersion] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [rolls, setRolls] = useState([])
  const [templateStack, setTemplateStack] = useState([])

  // Choices not on the stat block yet: { picks: { [stack index]: choices }, busy, error }. While busy, the
  // next change takes them along. Failed ones stay, so a choice that needs several picks can be finished.
  const [draft, setDraft] = useState(null)
  // Every change to the stack takes a number; an answer that comes back to a newer one is dropped.
  const stackSeq = useRef(0)
  const [note, setNote] = useState(null) // why the last template change didn't happen
  const startChange = useCallback((nextDraft = null) => {
    setDraft(nextDraft)
    setNote(null)
    return ++stackSeq.current
  }, [])
  // False from a creature or format pick until its stat block loads. The previous block
  // stays on screen meanwhile, and a template added to it would land on the new pick.
  const baseLoaded = useRef(false)

  // b68i3: our files' formats mean nothing to a visitor, so they're offered only to someone whose link names one.
  const [pickFormat] = useState(() => new URLSearchParams(window.location.search).has('v'))

  // Fetch entry metadata (versions) when selection changes
  useEffect(() => {
    if (!selected) return
    let alive = true
    // A link's ?v= picks the format: read before the address is rewritten below.
    const linkedVersion = new URLSearchParams(window.location.search).get('v')
    setError(null)
    setVersions([])
    setSchemaVersion(null)
    setDefaultVersion(null)
    startChange()
    baseLoaded.current = false
    setTemplateStack([])
    ;(async () => {
      try {
        const res = await apiFetch(`${API}/entries/${entryKey(selected)}`)
        if (!res.ok) throw new Error(`Could not load this entry (${res.status}).`)
        const data = await res.json()
        if (!alive) return
        if (data.versions) {
          setVersions(data.versions)
          setDefaultVersion(data.entry.current_schema_version)
          const prev = linkedVersion || (pickFormat ? schemaVersion : null) // with no menu there'd be no way back
          const match = prev && data.versions.find((v) => v.schema_version === prev)
          setSchemaVersion(match ? prev : data.entry.current_schema_version)
        }
      } catch (e) {
        console.error('Failed to fetch versions:', e)
        if (!alive) return
        setError(e.message)
        setOriginalCreature(null)
      }
    })()
    return () => {
      alive = false
    }
  }, [selected])

  // Fetch full creature JSON when version changes
  useEffect(() => {
    if (!selected || !schemaVersion) return
    let alive = true
    setLoading(true)
    setError(null)
    startChange()
    baseLoaded.current = false
    setTemplateStack([])
    ;(async () => {
      try {
        const params = new URLSearchParams({ version: schemaVersion })
        const res = await apiFetch(`${API}/entries/${entryKey(selected)}/full?${params}`)
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
        const data = await res.json()
        if (!alive) return
        setOriginalCreature(data)
        baseLoaded.current = true
      } catch (e) {
        console.error('Failed to fetch creature:', e)
        if (!alive) return
        setError(e.message)
        setOriginalCreature(null)
      }
      setLoading(false)
    })()
    return () => {
      alive = false
      setLoading(false)
    }
  }, [selected, schemaVersion])

  // While a template apply is in flight the selections panel is frozen:
  // a pick landing mid-flight would be silently overwritten by a template
  // push computed from the pre-pick base (and diverge from deep-link replay).
  const [tmplBusy, setTmplBusy] = useState(false)
  const unsettled = draft?.busy ? draft.picks : {}
  const undo = draft?.busy ? draft.undo : null
  // Applies picks to a stack, from the lowest one up. undo: the stack to go back to if that
  // fails, when a template was just taken off from under others.
  const applyPicks = useCallback(async (stack, picks, undo = null) => {
    const seq = startChange({ picks, busy: true, undo })
    const from = Math.min(...Object.keys(picks))
    try {
      const next = await replay(originalCreature, stack.slice(0, from), withPicks(stack, picks).slice(from), applyEntry)
      if (seq !== stackSeq.current) return
      setTemplateStack(next)
      setDraft(null)
    } catch (e) {
      console.error('Apply selections failed:', e)
      if (seq !== stackSeq.current) return
      if (undo) {
        setTemplateStack(undo)
        setDraft(null)
        setNote('Could not remove the template. Try again.')
      } else setDraft({ picks, error: String(e.message || e) })
    }
  }, [originalCreature, startChange])

  const handleApplyTemplate = useCallback(async (template) => {
    if (!baseLoaded.current) return
    const picks = unsettled
    const seq = startChange(draft?.busy ? draft : null)
    setTmplBusy(true)
    try {
      const at = placeFor(templateStack, template)
      const added = { template: { entry_id: template.entry_id, game_id: template.game_id, name: template.name }, selections: [] }
      const from = Math.min(at, ...Object.keys(picks))
      const next = await replay(originalCreature, templateStack.slice(0, from), withPicks(templateStack, picks).toSpliced(at, 0, added).slice(from), applyEntry)
      // The creature, its format or the stack changed meanwhile: this answer is for the old one.
      if (seq !== stackSeq.current) return
      setTemplateStack(next)
      setDraft(null)
    } catch (e) {
      if (seq === stackSeq.current) {
        if (Object.keys(picks).length) applyPicks(templateStack, picks, undo) // without the add
        setNote(`Could not add the ${template.name} template. Try again.`)
      }
      throw e
    } finally {
      setTmplBusy(false)
    }
  }, [originalCreature, templateStack, draft, startChange, applyPicks])

  const handleRemove = useCallback((i) => {
    const kept = templateStack.toSpliced(i, 1)
    const picks = picksWithout(templateStack, unsettled, i)
    startChange()
    setTemplateStack(kept)
    // The ones above still have the removed one's changes until they're applied again.
    if (Object.keys(picks).length) applyPicks(kept, picks, undo || (i < kept.length ? templateStack : null))
  }, [templateStack, draft, startChange, applyPicks])

  const handleClearAll = useCallback(() => {
    startChange()
    setTemplateStack([])
  }, [startChange])

  const handleRoll = useCallback((rollData) => {
    setRolls((prev) => [{ ...rollData, ts: Date.now() }, ...prev].slice(0, 20))
  }, [])

  // Restore a deep-linked template stack once the base creature is loaded:
  // sequential applies, selections included, then a single stack commit.
  useEffect(() => {
    if (!initialStack || initialStack.length === 0 || !originalCreature) return
    let cancelled = false
    ;(async () => {
      let stack = []
      for (const entry of initialStack) {
        try {
          const { g, s } = entry
          stack = await replay(originalCreature, stack, [{ template: { game_id: g }, selections: s || [] }], applyEntry)
          // The template's own full entry (templateData) carries its name and ids.
          const last = stack.at(-1)
          const full = last.templateData
          // Without its name, Elite or Weak wouldn't be known as one, so a missing entry is asked for again.
          const row = full
            ? { entry_id: full['entry-id'], game_id: full['game-id'], name: full.name }
            : (await fetchJson(`/entries/${g}`).catch(() => null))?.entry
          last.template = { entry_id: row?.entry_id, game_id: row?.game_id || g, name: row?.name || g }
        } catch (e) {
          console.error('Deep-link restore stopped:', e)
          break
        }
      }
      if (!cancelled) {
        startChange()
        setTemplateStack(stack)
        onInitialStackConsumed && onInitialStackConsumed()
      }
    })()
    return () => { cancelled = true }
  }, [initialStack, originalCreature])

  // Keep the URL shareable: creature + schema version + template stack.
  // Not while a link's templates are still going on: a reload then would lose them.
  useEffect(() => {
    if (initialStack?.length) return
    writeDeepLink(selected, schemaVersion, defaultVersion, templateStack)
    // Back to a step from before a template was added: it's still on, so the address says so.
    const back = () => {
      if (new URLSearchParams(window.location.search).get('creature') === entryKey(selected)) writeDeepLink(selected, schemaVersion, defaultVersion, templateStack)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [selected, schemaVersion, defaultVersion, templateStack, initialStack])

  // Compute the displayed creature and merged patches
  const displayedCreature = templateStack.length > 0
    ? templateStack[templateStack.length - 1].creature
    : originalCreature

  // Merge all patch operations from the stack into one flat array
  const mergedPatches = useMemo(() => mergePatches(templateStack), [templateStack])

  // The applied-template sections come straight from the library helper.
  const appliedTemplates = useMemo(() => buildAppliedTemplates(templateStack), [templateStack])

  return (
    <div className="detail-panel">
      {loading && <div style={styles.status}>Loading...</div>}
      {error && <div style={{ ...styles.status, color: 'var(--error)' }}><Why of={`Error: ${error}`} /></div>}
      {displayedCreature && (
        <>
          <div style={styles.topBar}>
            {/* Keyed on what the link encodes, so a shown fallback link never goes stale. */}
            <ShareLink key={`${entryKey(selected)}:${schemaVersion}:${templateStack.length}`} />
          </div>
          <TemplateBar
            edition={displayedCreature.edition}
            templateStack={templateStack}
            onApply={handleApplyTemplate}
            onRemove={handleRemove}
            onClearAll={handleClearAll}
            error={note}
          />
          {templateStack.map((entry, i) => (
            <SelectionsPanel
              key={`${i}-${entryKey(entry.template)}`}
              entry={entry}
              answers={draft?.picks[i] || entry.selections}
              baseCreature={i > 0 ? templateStack[i - 1].creature : originalCreature}
              onChange={(choices) => applyPicks(templateStack, { ...unsettled, [i]: choices }, undo)}
              busy={draft?.picks[i] && draft.busy}
              error={draft?.picks[i] ? draft.error : null}
              frozen={tmplBusy || !!undo}
            />
          ))}
          <div style={styles.statBlock} data-testid="stat-block">
            <ErrorBoundary>
              <CreatureStatBlock
                data={displayedCreature}
                patches={mergedPatches}
                appliedTemplates={appliedTemplates}
                onRoll={handleRoll}
                onLoadMonster={onLoadMonster}
                get={fetchJson} // opt-in: linked conditions, spells and skills open in place
                imageBaseUrl={`${API}/images`}
              />
              <Licence key={entryKey(selected)} data={displayedCreature} added={templateStack.map((e) => e.templateData?.license || {})} />
            </ErrorBoundary>
          </div>
          {pickFormat && <FormatPicker versions={versions} current={schemaVersion} onChange={setSchemaVersion} />}
        </>
      )}
      {rolls.length > 0 && (
        <div style={styles.rollLog}>
          <strong>Roll Log</strong>
          <button
            style={styles.rollLogClear}
            onClick={() => setRolls([])}
            title="Clear the roll log"
          >
            Clear
          </button>
          {rolls.map((r, i) => (
            <div key={r.ts + i} style={styles.rollEntry}>
              <span style={{ color: 'var(--roll)' }}>{r.label}</span>
              {r.formula && <span style={{ color: 'var(--muted)' }}> — {r.formula}</span>}
              {r.type === 'complex' && r.structuredFormula && (
                <span style={{ color: 'var(--muted)' }}>
                  {' — '}
                  {r.structuredFormula.formulas
                    .map((f) => f.formula || f.label)
                    .join(' + ')}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}



// --- Selections Panel ---
// Renders the engine's surfaced selections for one applied template
// (patch doc "selections", engine contract: id + selection {options?,
// min/max?, description?, constraint?}). Structured selects pick option
// indices; descriptor selects (Air's spell swap) build client-computed
// effects: a name-filtered replace of a creature spell with one fetched
// from the API. Applying re-runs the template with the selections payload.
function flattenCreatureSpells(creature) {
  // Heightened cantrips share the numeric level of their heightening
  // ("Cantrips (5th)" carries level: 5) — group by level_text so cantrips
  // form their own rank entry, and searches for their replacements use
  // rank 0 (cantrip-rank air spells like Gale Blast).
  const out = []
  const oas = creature?.stat_block?.offense?.offensive_actions || []
  for (const oa of oas) {
    const lists = oa.spells?.spell_list || []
    for (const lvl of lists) {
      const isCantrip = lvl.cantrips === true
      for (const sp of lvl.spells || []) {
        out.push({
          name: sp.name,
          level: lvl.level,
          level_text: lvl.level_text,
          group: isCantrip ? `cantrip` : `rank${lvl.level}`,
          searchRank: isCantrip ? 0 : lvl.level,
          label: isCantrip ? `Cantrips ${lvl.level_text}` : `Rank ${lvl.level}`,
        })
      }
    }
  }
  return out
}

function SpellSwapBuilder({ baseCreature, selection, edition, swapped, onAdd }) {
  // Published constraint: replace spells with <trait> spells OF THE SAME
  // RANK ("air spells", "water spells"...). Flow: pick the rank, pick the
  // creature's spell at that rank (sorted), pick a replacement from the
  // trait+rank-filtered list (type-to-filter dropdown via datalist).
  const [rank, setRank] = useState('')
  const [fromSpell, setFromSpell] = useState('')
  const [replacement, setReplacement] = useState(null) // chosen option object
  const [options, setOptions] = useState([])

  // The engine surfaces the swap constraint structurally: selection.constraint
  // is the required trait ("air"). Older data without the field falls back
  // to parsing the LAST "with <x> spells" qualifier from the description.
  const descMatches = [...(selection?.description || '').matchAll(/\bwith ([a-z]+) spells\b/gi)]
  const rawTrait = selection?.constraint
    || (descMatches.length ? descMatches[descMatches.length - 1][1] : null)
  const trait = rawTrait ? rawTrait[0].toUpperCase() + rawTrait.slice(1).toLowerCase() : null

  const creatureSpells = useMemo(() => flattenCreatureSpells(baseCreature), [baseCreature])
  const ranks = useMemo(() => {
    const seen = new Map()
    for (const sp of creatureSpells) {
      if (!seen.has(sp.group)) seen.set(sp.group, { group: sp.group, label: sp.label, searchRank: sp.searchRank })
    }
    return [...seen.values()].sort((a, b) => a.searchRank - b.searchRank)
  }, [creatureSpells])
  const rankEntry = ranks.find((r) => r.group === rank)
  const spellsAtRank = useMemo(
    () => creatureSpells
      .filter((sp) => sp.group === rank)
      // a spell already swapped out this round can't be swapped again
      .filter((sp) => !(swapped || []).includes(sp.name))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [creatureSpells, rank, swapped]
  )

  // trait + rank + edition filtered replacement list, sorted by name
  useEffect(() => {
    if (!rankEntry || !trait) { setOptions([]); return }
    let cancelled = false
    ;(async () => {
      try {
        // Cantrip slots take cantrips of any printed rank (the index stores
        // cantrips at their rank, never level 0) — filter by the Cantrip
        // trait instead of a level. Ranked slots keep the exact-level match.
        const params = rankEntry.searchRank === 0
          ? new URLSearchParams({ type: 'spells', traits: `${trait},Cantrip`, limit: '100' })
          : new URLSearchParams({
            type: 'spells', traits: trait, level: String(rankEntry.searchRank), limit: '100',
          })
        if (edition) params.set('edition', edition)
        const res = await apiFetch(`${API}/search?${params}`)
        const data = await res.json()
        if (!cancelled) {
          setOptions((data.results || []).sort((a, b) => a.name.localeCompare(b.name)))
        }
      } catch { if (!cancelled) setOptions([]) }
    })()
    return () => { cancelled = true }
  }, [rankEntry && rankEntry.group, trait, edition])

  if (creatureSpells.length === 0) {
    return <div style={styles.selectionNote}>Creature has no spells to swap.</div>
  }
  if (!trait) {
    return <div style={styles.selectionNote}>Free-form selection — no trait constraint recognized.</div>
  }

  const addSwap = () => {
    const chosen = replacement
    if (!fromSpell || !chosen) return
    // The engine owns swap semantics: it validates trait + rank and builds
    // the replacement entry. The client sends only names and ids.
    onAdd(
      { from: fromSpell, replacement_game_id: entryKey(chosen) },
      `${fromSpell} → ${chosen.name.toLowerCase()} (${rankEntry ? rankEntry.label : rank})`
    )
    setFromSpell(''); setReplacement(null)
  }

  return (
    <div style={styles.spellSwap}>
      <select style={styles.templateSelect} value={rank}
        onChange={(e) => { setRank(e.target.value); setFromSpell(''); setReplacement(null) }}>
        <option value="">— rank —</option>
        {ranks.map((r) => (
          <option key={r.group} value={r.group}>{r.label}</option>
        ))}
      </select>
      <select style={styles.templateSelect} value={fromSpell} disabled={rank === ''}
        onChange={(e) => setFromSpell(e.target.value)}>
        <option value="">— spell to replace —</option>
        {spellsAtRank.map((sp, i) => (
          <option key={i} value={sp.name}>{sp.name}</option>
        ))}
      </select>
      <SpellCombobox
        options={options}
        value={replacement}
        disabled={rank === ''}
        placeholder={!rankEntry ? 'pick a rank first' : `${trait.toLowerCase()} spells — ${rankEntry.label.toLowerCase()}…`}
        onChange={setReplacement}
      />
      <button
        style={styles.spellResult}
        disabled={!fromSpell || !replacement}
        onClick={addSwap}
      >
        Add swap
      </button>
    </div>
  )
}


// Combobox styled like a native select: click/focus opens the full sorted
// list, typing filters it, arrows + Enter or click choose, Escape closes.
// A typed exact match commits on Enter or when focus leaves. (The native
// <datalist> renders inconsistently and gives no dropdown affordance.)
function SpellCombobox({ options, value, disabled, placeholder, onChange }) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [active, setActive] = useState(-1)
  const boxRef = useRef(null)

  const shown = options.filter((o) =>
    o.name.toLowerCase().includes((open ? filter : '').toLowerCase()))

  // Same-name printings (Arms of Nature in Rage of Elements AND Divine
  // Mysteries) must be tellable apart and individually selectable: label
  // duplicates with their source and commit the full option (by entryKey).
  const dupes = new Set()
  {
    const seen = new Set()
    for (const o of options) {
      const k = o.name.toLowerCase()
      if (seen.has(k)) dupes.add(k)
      seen.add(k)
    }
  }
  const labelFor = (o) =>
    dupes.has(o.name.toLowerCase()) && o.source ? `${o.name} (${o.source})` : o.name

  const commit = (opt) => {
    onChange(opt)
    setOpen(false)
    setActive(-1)
  }

  // Closing without an explicit pick keeps a typed exact match — only when
  // it is unambiguous. A duplicated name keeps the list open so the user
  // picks a printing instead of silently losing the input.
  const settle = () => {
    const q = filter.trim().toLowerCase()
    const exact = options.filter((o) => o.name.toLowerCase() === q)
    if (exact.length > 1) return
    if (exact.length === 1) onChange(exact[0])
    setOpen(false)
    setActive(-1)
  }

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) settle()
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  })

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) setOpen(true)
      else setActive((a) => Math.min(a + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && active >= 0 && shown[active]) commit(shown[active])
      else if (open) settle()
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  return (
    <span ref={boxRef} style={styles.comboWrap}>
      <input
        style={styles.comboInput}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        disabled={disabled}
        placeholder={placeholder}
        value={open ? filter : (value ? labelFor(value) : '')}
        onFocus={() => { setOpen(true); setFilter(''); setActive(-1) }}
        onBlur={(e) => {
          if (boxRef.current && !boxRef.current.contains(e.relatedTarget)) settle()
        }}
        onChange={(e) => { setFilter(e.target.value); setOpen(true); setActive(-1) }}
        onKeyDown={onKeyDown}
      />
      <span style={styles.comboArrow}>▾</span>
      {open && !disabled && (
        <div style={styles.comboList} role="listbox">
          {shown.length === 0 && <div style={styles.comboEmpty}>no matches</div>}
          {shown.map((o, i) => (
            <div
              key={entryKey(o)}
              role="option"
              aria-selected={i === active}
              style={i === active
                ? { ...styles.comboOption, background: 'var(--hover)' }
                : styles.comboOption}
              onMouseEnter={() => setActive(i)}
              onMouseDown={() => commit(o)}
            >
              {labelFor(o)}
            </div>
          ))}
        </div>
      )}
    </span>
  )
}


// Free-form skill input for choose_skill selections (Corrupt's official
// bully): standard Int/Wis/Cha skills offered as suggestions, arbitrary
// Lores typed freely. Commits on Enter or blur.
const SKILL_SUGGESTIONS = [
  'Arcana', 'Crafting', 'Deception', 'Diplomacy', 'Intimidation', 'Medicine',
  'Nature', 'Occultism', 'Performance', 'Religion', 'Society', 'Survival',
]
function SkillChoiceInput({ id, value, disabled, onCommit }) {
  const [draft, setDraft] = useState(value)
  const draftRef = useRef(value)
  useEffect(() => { setDraft(value); draftRef.current = value }, [value])
  const commit = () => {
    const v = draftRef.current.trim()
    if (v !== value) onCommit(v)
  }
  const listId = `skill-suggestions-${id}`
  return (
    <span>
      <input
        style={styles.comboInput}
        list={listId}
        placeholder="skill (e.g. Legal Lore)…"
        disabled={disabled}
        value={draft}
        onChange={(e) => { setDraft(e.target.value); draftRef.current = e.target.value }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            // Datalist keyboard-select dispatches keydown BEFORE replacing
            // the value; defer so the input event lands in draftRef first.
            setTimeout(commit, 0)
          }
        }}
      />
      <datalist id={listId}>
        {SKILL_SUGGESTIONS.map((n) => <option key={n} value={n} />)}
      </datalist>
    </span>
  )
}

// An answer carries only the new spell's id, so its words are kept from when it was picked.
const swapWords = new Map()
const swapKey = (swap) => JSON.stringify(swap)

// Every pick applies at once, so the stat block always shows what the panel does.
function SelectionsPanel({ entry, answers, baseCreature, onChange, busy, error, frozen }) {
  const uid = useId() // the same template can be on a creature twice
  const selections = entry.patches?.selections || []
  if (selections.length === 0) return null

  const answerTo = (id) => answers.find((a) => a.id === id)
  const answer = (id, change) => onChange(withAnswer(selections, answers, id, change))

  return (
    <fieldset aria-label={`Selections for ${entry.template.name}`} disabled={frozen} style={{ ...styles.selectionsPanel, minWidth: 0 }}>
      <strong>Selections — {entry.template.name}</strong>
      {selections.map((sel) => {
        const opts = sel.selection?.options || []
        const max = sel.selection?.max
        const many = howMany(sel.selection)
        const picked = pickedOptions(sel.selection, answerTo(sel.id))
        const full = isFull(picked, sel.selection)
        const swaps = answerTo(sel.id)?.spell_swaps || []
        const pick = (i) => {
          const now = togglePick(picked, i, sel.selection)
          if (now !== picked) answer(sel.id, { option_indices: [...now].sort((a, b) => a - b) })
        }
        return (
          <div key={sel.id} role="group" aria-labelledby={`${uid}${sel.id}`} style={styles.selectionBlock}>
            <div id={`${uid}${sel.id}`} style={styles.selectionDesc}>
              <Markdown text={[
                sel.selection?.description || sel.selection?.action || sel.change_category,
                sel.selection?.constraint ? `— ${sel.selection.constraint}` : '',
                many ? `*(${many})*` : '',
              ].filter(Boolean).join(' ')} />
            </div>
            {sel.selection?.action === 'choose_skill' ? (
              <SkillChoiceInput
                id={`${uid}${sel.id}`.replace(/\W/g, '-')}
                value={answerTo(sel.id)?.skill || ''}
                disabled={frozen}
                onCommit={(skill) => answer(sel.id, { skill })}
              />
            ) : opts.length > 0 ? (
              <>
                {opts.map((opt, i) => {
                  const off = full && !picked.has(i)
                  const name = optionName(opt, i)
                  // Needs a deity named with it, which only Monster Lab can do; the API refuses it bare (w6dve.9).
                  if (opt.choose_deity) return <p key={i} style={styles.selectionNote}>{name}: Monster Lab can add this template with any deity.</p>
                  return (
                    <OptionWords key={i} option={opt} name={name}>
                    <label className="selection-option" style={{ ...styles.selectionOption, ...(off && styles.selectionOff) }}>
                      <input
                        type={onlyOne(sel.selection) ? 'radio' : 'checkbox'}
                        name={`${uid}${sel.id}`}
                        checked={picked.has(i)}
                        disabled={off}
                        onChange={() => pick(i)}
                      />
                      {name}
                    </label>
                    </OptionWords>
                  )
                })}
                {max > 1 ? (
                  <div role="status" style={full ? styles.selectionNote : undefined}>
                    {full ? `${picked.size} of ${max} picked: untick one to pick another.` : ''}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <SpellSwapBuilder
                  baseCreature={baseCreature}
                  selection={sel.selection}
                  edition={baseCreature && baseCreature.edition}
                  swapped={swaps.map((sw) => sw.from)}
                  onAdd={(swap, words) => {
                    swapWords.set(swapKey(swap), words)
                    answer(sel.id, { spell_swaps: [...swaps, swap] })
                  }}
                />
                {swaps.map((sw, i) => (
                  <div key={i} style={styles.selectionNote}>
                    {swapWords.get(swapKey(sw)) || `${sw.from} → (restored swap)`}{' '}
                    <button
                      style={styles.rollLogClear}
                      onClick={() => answer(sel.id, { spell_swaps: swaps.filter((_, j) => j !== i) })}
                    >
                      remove
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        )
      })}
      {busy ? <div style={styles.selectionNote}>Applying…</div> : null}
      {!busy && error ? (
        <div style={{ ...styles.selectionNote, color: 'var(--error)' }}>
          Failed: {error} — the stat block was not changed; remove or fix the offending choice.
        </div>
      ) : null}
    </fieldset>
  )
}

// --- Share link ---
// ak57: one "Copy link" button. It copies the URL as it is at click time (the
// deep-link effect rewrites it after render). The result is announced; if the
// clipboard refuses (http, no permission), the link is shown selected to copy by hand.
const COPY_KEYS = /Mac|iPhone|iPad/.test(typeof navigator !== 'undefined' ? navigator.platform : '') ? '⌘C' : 'Ctrl+C'
function ShareLink() {
  const [state, setState] = useState(null) // null | 'copied' | 'manual'
  const [href, setHref] = useState('')
  const copy = async () => {
    const url = window.location.href
    setHref(url)
    try {
      await navigator.clipboard.writeText(url)
      setState('copied')
      setTimeout(() => setState((s) => (s === 'copied' ? null : s)), 1500)
    } catch (e) {
      console.error('clipboard write failed:', e)
      setState('manual')
    }
  }
  return (
    <span style={styles.shareGroup}>
      <button type="button" className="share-copy" style={styles.shareCopy} onClick={copy}>Copy link</button>
      <span aria-live="polite" style={styles.shareStatus}>
        {state === 'copied' ? 'Copied' : state === 'manual' ? `Press ${COPY_KEYS}` : ''}
      </span>
      {state === 'manual' && (
        <input
          style={styles.shareInput}
          readOnly
          autoFocus
          value={href}
          onFocus={(e) => e.target.select()}
          aria-label="Link to copy"
        />
      )}
    </span>
  )
}

// --- App ---
// Signing in from Monster Lab comes back to it (?mode=lab).
const signInToLab = () => {
  window.history.replaceState(null, '', '?mode=lab')
  return auth.signIn()
}

// An open entry: creatures take templates, items take runes and spells, the rest is a card.
function Entry({ entry, stack, onStackUsed, onOpen }) {
  // A link's templates belong to its own creature, and are put on once.
  const initialStack = useMemo(() => (stack ? decodeStack(stack) : null), [stack])
  if (CREATURES.has(entry.type)) return <DetailPanel selected={entry} onLoadMonster={onOpen} initialStack={initialStack} onInitialStackConsumed={onStackUsed} />
  return ITEMS.has(entry.type) ? <ItemDetail key={entryKey(entry)} item={entry} /> : <RulesDetail entry={entry} />
}

// Once the page has loaded and has nothing else to do.
function afterLoad(fn) {
  const idle = () => (window.requestIdleCallback || setTimeout)(fn)
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

function App() {
  // h1hn.20.5: optional sign-in, read from storage.
  const [user, setUser] = useState(undefined) // until we know
  useEffect(() => {
    const stop = auth.onUserChange(setUser)
    const known = (u) => {
      setUser(u)
      if (!u) afterLoad(auth.quietSignIn)
    }
    auth.getUser().then(known, () => known(null))
    return stop
  }, [])
  const seen = useSeen(user)
  // Monster Lab needs the reference's sign-in, so it's there only where sign-in is, and for who can see it (04mpl.7).
  const hasLab = auth.enabled && showsLab(seen, window.location.search)
  const lab = useMemo(() => (hasLab ? (...args) => searchLab(user, ...args) : null), [user, hasLab])

  return (
    <>
      <BrandBand app="rules-reference" authority={auth.authority} clientId={auth.clientId} seen={seen}
        user={user && { email: user.profile.email, picture: user.profile.picture }}
        onSignIn={auth.enabled ? auth.signIn : undefined} onSignOut={auth.signOut} />
      <TooMany />
      <LicenceContext.Provider value={LICENCE}>
        <RulesSearch
          Entry={Entry}
          labEntry={(creature, onOpen) => <LabDetail creature={creature} user={user} onLoadMonster={onOpen} />}
          searchLab={lab}
          signedIn={!!user}
          onSignIn={signInToLab}
        />
      </LicenceContext.Provider>
    </>
  )
}

// --- Styles ---
const styles = {
  modeBtn: {
    flex: 1,
    padding: '6px 10px',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    background: 'var(--field)',
    color: 'var(--muted)',
    cursor: 'pointer',
    fontSize: 13,
  },
  status: {
    padding: 12,
    color: 'var(--muted)',
  },
  statBlock: {
    background: 'var(--card)',
    borderRadius: 6,
    padding: 16,
    marginBottom: 16,
  },
  formatLine: { display: 'block', margin: '-8px 0 16px', textAlign: 'right', color: 'var(--muted)', fontSize: 12 },
  formatSelect: {
    padding: '2px 6px',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    background: 'var(--field)',
    color: 'var(--muted)',
    fontSize: 12,
  },
  templateSelect: {
    padding: '4px 8px',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    background: 'var(--field)',
    color: 'var(--fg)',
    fontSize: 12,
    cursor: 'pointer',
  },
  itemBar: { display: 'flex', justifyContent: 'flex-end', marginBottom: 12 },
  topBar: {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: 12,
    margin: '8px 12px 0',
  },
  shareGroup: { display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 },
  shareInput: {
    width: '20rem',
    maxWidth: '100%',
    minWidth: 0,
    padding: '4px 8px',
    background: 'var(--field)',
    color: 'var(--muted)',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  shareCopy: {
    padding: '3px 12px',
    background: 'var(--field)',
    color: 'var(--fg)',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    cursor: 'pointer',
  },
  shareStatus: { color: 'var(--muted)', fontSize: 12 },
  selectionsPanel: {
    margin: '8px 12px',
    padding: '8px 12px',
    background: 'var(--card)',
    border: '1px solid var(--line)',
    borderRadius: 6,
  },
  selectionBlock: { margin: '8px 0' },
  selectionDesc: { color: 'var(--muted)', marginBottom: 4 },
  selectionOption: { display: 'flex', alignItems: 'center', gap: 8, margin: '2px 0 2px 12px', cursor: 'pointer' },
  selectionOff: { color: 'var(--muted)', cursor: 'default' },
  selectionNote: { color: 'var(--muted)', margin: '4px 0 4px 12px' },
  spellSwap: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 4px 12px' },
  comboWrap: { position: 'relative', display: 'inline-block' },
  comboInput: {
    padding: '4px 26px 4px 8px',
    background: 'var(--card)',
    color: 'var(--fg)',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    minWidth: 240,
    cursor: 'pointer',
  },
  comboArrow: {
    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
    pointerEvents: 'none', color: 'var(--muted)', fontSize: 11,
  },
  comboList: {
    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30,
    maxHeight: 220, overflowY: 'auto',
    background: 'var(--card)', border: '1px solid var(--edge)', borderRadius: 4,
    boxShadow: '0 4px 12px rgba(0,0,0,.5)',
  },
  comboOption: { padding: '5px 10px', cursor: 'pointer', borderBottom: '1px solid var(--line)' },
  comboEmpty: { padding: '5px 10px', color: 'var(--muted)' },
  spellResult: {
    padding: '2px 10px',
    background: 'var(--field)',
    color: 'var(--good)',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    cursor: 'pointer',
  },
  rollLogClear: {
    marginLeft: 12,
    padding: '2px 10px',
    background: 'var(--field)',
    color: 'var(--fg)',
    border: '1px solid var(--edge)',
    borderRadius: 4,
    cursor: 'pointer',
  },
  rollLog: {
    background: 'var(--field)',
    borderRadius: 6,
    padding: 12,
    fontSize: 12,
    lineHeight: '1.6em',
  },
  rollEntry: {
    borderBottom: '1px solid var(--line)',
    padding: '4px 0',
  },
}

// Back from auth-service: finish signing in, return to the page it started on, then render.
async function start() {
  if (auth.enabled && auth.inQuietFrame()) return auth.answerQuietly().catch((e) => console.warn('quiet sign-in:', e.message))
  if (auth.enabled && window.location.pathname === auth.CALLBACK_PATH) {
    try {
      window.history.replaceState(null, '', await auth.completeSignIn())
    } catch (e) {
      console.error('sign-in failed', e) // a stale or replayed callback: carry on signed out
      window.history.replaceState(null, '', '/')
    }
  }
  createRoot(document.getElementById('root')).render(<App />)
}
start()
