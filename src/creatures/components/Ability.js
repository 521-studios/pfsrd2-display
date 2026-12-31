import React, { useState } from 'react'
import Action from './Action'
import Modifiers from './Modifiers'
import RuleHost from '../../shared/RuleHost'
import Changed, { EditNote, Editable } from '../../shared/Changed'
import { useDisplay } from '../../context/DisplayContext'
import { SAVE_NAMES } from '../../shared/pf2e'
import UMAExpansion from '../../shared/UMAExpansion'
import { damageText, inlineTraits } from '../../shared/utils'
import { isPathAdded, isPathChanged } from '../../shared/patches'
import Markdown, { MARKS } from '../../shared/Markdown'

// "2d6" isn't said by "2d6+4".
const wordRe = (s, flags = '') =>
  new RegExp(`(?<!\\w)${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w|[+−–-]\\d)`, flags)

const list = (v) => (Array.isArray(v) ? v : v ? [v] : [])

// A changed save DC, check DC or damage is highlighted wherever the ability's text says it,
// since the stat line that would show the highlight is usually not printed (y57m). One of a
// degree's own (degree_effects) is highlighted in that degree's text only (1n2za). An ability
// that is new as a whole has its block highlight instead.
// ponytail: dice only, as a flat "5" would also match "5 feet"; one published creature has flat damage.
// ponytail: a save and a check with the same number are both marked if only one changed.
const numbersOf = (part, path) => [
  ...list(part.saving_throw).map((st, j) => ({
    path: `${path}/saving_throw${Array.isArray(part.saving_throw) ? `/${j}` : ''}`, says: st.dc && `DC ${st.dc}`,
  })),
  ...list(part.checks).map((c, j) => ({ path: `${path}/checks/${j}`, says: c.dc && `DC ${c.dc}` })),
  ...list(part.damage).map((d, j) => ({ path: `${path}/damage/${j}`, says: /\dd\d/.test(d.formula) && d.formula })),
]
const changedNumbers = (ability, basePath, changedPaths) => {
  if (!basePath || isPathAdded(changedPaths, basePath)) { return [] }
  return [
    ...numbersOf(ability, basePath),
    ...list(ability.degree_effects).flatMap((d, k) => (
      numbersOf(d, `${basePath}/degree_effects/${k}`).map((n) => ({ ...n, degree: d.degree })))),
  ].filter((n) => n.says && isPathChanged(changedPaths, n.path))
}

// buttons, plus where content says each changed number outside them.
const withHighlights = (content, buttons, numbers) => {
  if (typeof content !== 'string' || MARKS.test(content)) { return buttons }
  const spans = [...buttons]
  for (const { path, says } of numbers) {
    for (const m of content.matchAll(wordRe(says, 'g'))) {
      const [start, end] = [m.index, m.index + m[0].length]
      if (!spans.some((t) => start < t.end && t.start < end)) { spans.push({ path, start, end }) }
    }
  }
  return spans
}

const Ability = (props) => {
  const { ability, i, basePath } = props
  const [umaExpanded, setUmaExpanded] = useState(false)
  const { editLabel, onEdit, editSpan, changedPaths } = useDisplay()

  if (!ability) { return null }

  // Books print the save DC, damage, area and range once, inside the sentence. A
  // structured stat line renders only when the prose doesn't already say it, so a
  // template-changed DC (absent from the unchanged text) still shows (lcyx).
  const prose = [ability.text, ability.effect].filter(Boolean).join(' ')
  const says = (s) => !!s && wordRe(s).test(prose)
  const saves = list(ability.saving_throw)
  const isActivation = ability.subtype === 'activation'
  const show = {
    area: !!ability.area && ability.area.length > 0 && !ability.area.every((a) => says(a.text)),
    range: !!ability.range && !says(ability.range.text),
    save: saves.length > 0 && !saves.every((st) => st.dc && says(`DC ${st.dc}`)),
    damage: !!ability.damage && ability.damage.length > 0 && !ability.damage.every((d) => says(d.formula)),
  }

  // Numbers the consumer can edit are buttons in the sentence that states them. The stat
  // line is printed, and has the button instead, if any of its numbers has no such place.
  const taken = []
  const usable = (span) => {
    const { field, start, end } = span || {}
    const content = field === 'text' || field === 'effect' ? ability[field] : null
    if (typeof content !== 'string' || MARKS.test(content)) { return null }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > content.length) { return null }
    if (taken.some((t) => t.field === field && start < t.end && t.start < end)) { return null }
    taken.push(span)
    return { field, start, end }
  }
  const editable = (field, entries) => (onEdit && editLabel && basePath && Array.isArray(entries) ? entries : [])
    .map((_, j) => `${basePath}/${field}/${j}`)
    .map((path) => ({ path, label: editLabel(path) }))
    .filter((e) => e.label)
    .map((e) => ({ ...e, ...usable(editSpan?.(e.path)) }))
  const editSaves = editable('saving_throw', ability.saving_throw)
  const editDamage = editable('damage', ability.damage)
  if (editSaves.some((e) => !e.field)) show.save = true
  if (editDamage.some((e) => !e.field)) show.damage = true
  const inProse = [...(show.save ? [] : editSaves), ...(show.damage ? [] : editDamage)]

  const changed = changedNumbers(ability, basePath, changedPaths)
  const highlights = (content, buttons = [], degree) =>
    withHighlights(content, buttons, changed.filter((n) => !n.degree || n.degree === degree))

  const renderAction = (ability) => {
    const action = ability.action_type || ability.action
    if (!action) { return null }
    return (
      <span>
        {' '}
        <Action name={action.name} tight={isActivation} />
      </span>)
  }

  const renderActivation = (ability) => {
    const how = [ability.activation_time, ...(ability.activation_types || []).map((t) => t.value)].filter(Boolean).join(', ')
    return how ? <span>{' '}<Markdown text={how} /></span> : null
  }

  const renderTraits = (ability) => {
    if (!ability.traits) { return null }
    return (
      <span>
        {' '}
        ({inlineTraits(ability.traits)})
      </span>
    )
  }

  const renderRange = (ability) => {
    if (!show.range) { return null }
    const r = ability.range
    const display = r.touch ? 'touch' : r.text || `${r.range} ${r.unit}`
    return (
      <span>
        {' '}
        <strong className="Monster__ability-label">Range</strong>
        {' '}
        <span>{display}<Modifiers modifiers={r.modifiers} /></span>
      </span>
    )
  }

  const renderArea = (ability) => {
    if (!show.area) { return null }
    return (
      <span>
        {' '}
        <strong className="Monster__ability-label">Area</strong>
        {' '}
        {ability.area.map((a, i) => a.text || `${a.size}-${a.unit} ${a.shape}`).join(', ')}
      </span>
    )
  }

  const renderSavingThrow = (ability) => {
    if (!show.save) { return null }
    // saving_throw is an array in 1.4, an object in 1.3
    const isArray = Array.isArray(ability.saving_throw)

    return (
      <span>
        {' '}
        <strong className="Monster__ability-label">{ability.ability_type === 'affliction' ? 'Saving Throw' : 'Save'}</strong>
        {' '}
        {saves.map((st, j) => (
          <React.Fragment key={j}>
          {j > 0 ? ', ' : ''}
          <Changed path={basePath ? (isArray ? `${basePath}/saving_throw/${j}` : `${basePath}/saving_throw`) : null}>
            {!st.dc && st.text ? (
              // No number: the printed text is the rule for setting the DC. The line adds its own full stop.
              <Markdown text={st.text.replace(/\.\s*$/, '')} links={ability.links} />
            ) : (
            <span>
              DC{st.dc ? ` ${st.dc}` : ''}
              {st.basic || st.result === 'basic' ? ' basic' : ''}
              {st.save_type ? ` ${SAVE_NAMES[st.save_type] || st.save_type}` : ''}
              {st.result && st.result !== 'basic' ? ` ${st.result}` : ''}
              <Modifiers modifiers={st.modifiers} />
            </span>
            )}
          </Changed>
          </React.Fragment>
        ))}
      </span>
    )
  }

  const renderDamage = (ability) => {
    if (!show.damage) { return null }
    return (
      <Changed path={basePath ? `${basePath}/damage` : null} edit={false}>
        <span>
          {' '}
          <strong className="Monster__ability-label">Damage</strong>
          {' '}
          {ability.damage.map((d, j) => (
            <React.Fragment key={j}>
              {j > 0 ? ', ' : ''}
              <Editable path={basePath ? `${basePath}/damage/${j}` : null}>{damageText(d)}</Editable>
            </React.Fragment>
          ))}
        </span>
      </Changed>
    )
  }

  const renderSuccess = (degree, name) => {
    const success = ability[degree]
    if (!success) { return null }
    return (
      <div className='Monster__ability_success' key={name}>
        <RuleHost>
          <strong className="Monster__ability-label">{name}</strong>
          {' '}<Markdown text={success} links={ability.links} edits={highlights(success, [], degree)} />
        </RuleHost>
      </div>
    )
  }

  // Sections around the ability text, in book order: cost/prerequisites/frequency/
  // trigger lead, the text sits where an unlabelled Effect would, then effect,
  // onset, duration, stages and Special (lcyx). A section is joined to the one
  // before it with "; " unless that one already ends a sentence; the first gets " ".
  const sections = [
    { label: null, content: ability.context },
    { label: 'Cost', content: ability.cost },
    { label: 'Prerequisite', content: ability.prerequisite },
    // A breath weapon's "can't use … again for 1d4 rounds" is parsed into frequency;
    // the book prints no label for it, so it shows only when the prose doesn't say it.
    // An item activation's is always printed.
    { label: 'Frequency', content: !isActivation && says(ability.frequency) ? null : ability.frequency },
    { label: 'Trigger', content: ability.trigger },
    { label: 'Requirements', content: ability.requirement },
    { label: 'Requirements', content: ability.requirements },
    { label: null, content: ability.text, field: 'text' },
    { label: 'Effect', content: ability.effect, field: 'effect' },
    { label: 'Onset', content: ability.onset },
    { label: 'Maximum Duration', content: ability.maximum_duration },
  ]
    .filter((seg) => seg.content)
    .concat((ability.stages || []).map((s, j) => ({ label: s.name || `Stage ${j + 1}`, content: s.text })))
    .concat(ability.special ? [{ label: 'Special', content: ability.special }] : [])
  const segments = sections.map((seg, k) => (
    <span key={k}>
      {k === 0 || /[.!?]\s*$/.test(sections[k - 1].content) ? ' ' : '; '}
      {seg.label ? <><strong className="Monster__ability-label">{seg.label}</strong>{' '}</> : null}
      <Markdown text={seg.content} links={ability.links} edits={highlights(seg.content, inProse.filter((e) => seg.field && e.field === seg.field))} />
    </span>
  ))

  // A trailing "." goes before the ability text iff a stat line rendered (2ne). The books
  // put ";" between an item activation's cost and what follows (lh6d), and after a
  // poison's or disease's save when a labelled section is next (ojsas).
  const period = show.save && ability.ability_type === 'affliction' && sections[0]?.label ? ';'
    : show.area || show.range || show.save || show.damage ? '.'
      : isActivation && segments.length > 0 ? ';' : ''

  const degrees = [
    renderSuccess('critical_success', 'Critical Success'),
    renderSuccess('success', 'Success'),
    renderSuccess('failure', 'Failure'),
    renderSuccess('critical_failure', 'Critical Failure'),
  ].filter(Boolean)
  const note = <EditNote path={basePath} />

  const name = ability.activation_name ? `${ability.name}—${ability.activation_name}` : ability.name
  const hasUMA = !!ability.universal_monster_ability
  // An editor's button replaces the toggle: its dialog can show the rules.
  const editName = !!(onEdit && basePath && editLabel?.(basePath))
  const nameEl = hasUMA && !editName ? (
    <button type="button" className="Monster__uma-toggle" aria-expanded={umaExpanded} onClick={() => setUmaExpanded(!umaExpanded)}>
      <strong className="Monster__ability-name">{name}</strong>
    </button>
  ) : (
    <Editable path={basePath} quiet><strong className="Monster__ability-name">{name}</strong></Editable>
  )

  // A template-ADDED ability highlights as a block: basePath is the
  // ability's own indexed path (buildChangedPaths marks appended indices).
  // Sub-field highlights (saving_throw, damage) cover in-place
  // modification of existing abilities — added-only, so a DC tweak inside
  // an existing ability doesn't light the whole block.
  // NOTE: only saving_throw and damage have inner wrappers because those
  // are the only ability subfields any template modifies in place today.
  // A future template targeting text/range/area/traits needs a matching
  // inner Changed wrapper here or the modification renders unhighlighted
  // (tracked in beads).
  return (
    <Changed path={basePath} block added key={i}>
    <div>
      <RuleHost>
      {nameEl}{
        renderAction(ability)
      }{
        renderActivation(ability)
      }{
        renderTraits(ability)
      }{
        renderArea(ability)
      }{
        renderRange(ability)
      }{
        renderSavingThrow(ability)
      }{
        renderDamage(ability)
      }{period}{
        segments
      }{degrees.length ? null : note}
      {umaExpanded ? <UMAExpansion uma={ability.universal_monster_ability} /> : null}
      </RuleHost>
      {degrees}{degrees.length ? note : null}
    </div>
    </Changed>
  )
}

export default Ability
