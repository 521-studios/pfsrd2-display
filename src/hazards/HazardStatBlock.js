import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Ability from '../creatures/components/Ability'
import Action from '../creatures/components/Action'
import Save from '../creatures/components/Save'
import Protection from '../creatures/components/Protection'
import Markdown from '../shared/Markdown'
import RuleHost from '../shared/RuleHost'
import SourceLines from '../shared/SourceLines'
import { inlineTraits } from '../shared/utils'
import { EditionMark } from '../context/EntryLinks'
import { DisplayProvider } from '../context/DisplayContext'

// Renders a hazard (or weather hazard) from its JSON. Hazards are flat under a
// `hazard` key (feat/spell convention), NOT nested under stat_block like creatures —
// so this reads doc.hazard and feeds the shared creature leaf components (Ability,
// Attack, Save, Protection) the objects that are the same shape, just unwrapped.
//
// Absence is meaningful: a haunt has no AC/HP to attack, so those lines are simply
// omitted (not rendered as unknown). Stealth is a DC (simple) OR a modifier (complex);
// render the field that's present.
export default function HazardStatBlock({ data, onRoll = () => {}, get = null }) {
  if (!data) return null
  const h = data.hazard || data
  const provider = { onRoll, onLoadMonster: () => {}, monsterName: h.name, changedPaths: null, get, edition: data.edition }

  const stealth = h.stealth || null
  const stealthText = stealth
    ? stealth.dc != null
      ? `DC ${stealth.dc}`
      : stealth.value != null
        ? signed(stealth.value)
        : null
    : null

  const saves = Array.isArray(h.saves) ? h.saves : []
  const immunities = protections(h.immunities)
  const weaknesses = protections(h.weaknesses)
  const resistances = protections(h.resistances)
  const attacks = Array.isArray(h.attacks) ? h.attacks : []
  const abilities = (Array.isArray(h.abilities) ? h.abilities : []).map((a) => asPrinted(a, h))
  // The books print what sets the hazard off before its Routine, and the rest after its strikes (ojsas).
  const opens = (a, i) => a.action_type?.name === 'Reaction' || (i === 0 && !!a.trigger)
  const opening = abilities.filter(opens)
  const others = abilities.filter((a, i) => !opens(a, i))
  const parts = Array.isArray(h.components) ? h.components : []
  const hitpoints = [
    ...hardness(h),
    ...parts.filter((p) => p.hp == null).flatMap((p) => [...hardness(p, p.name), ...partImmunities(p)]),
    ...hp(h),
    ...parts.filter((p) => p.hp != null).flatMap((p) => [...hardness(p, p.name), ...hp(p, p.name), ...partImmunities(p)]),
  ]
  const results = DEGREES.filter(([key]) => h.routine_results?.[key])

  return (
    <DisplayProvider value={provider}>
      <div className="Monster" data-testid="hazard-stat-block">
        <div className="Monster__header">
          <div className="Monster__name">{h.name}</div>
          <div className="Monster__level">{h.level != null ? `Hazard ${h.level}` : null}<EditionMark data={data} /></div>
        </div>
        <hr />
        <Traits traits={h.traits} />

        {stealthText || stealth?.note ? (
          <div className="Monster__hazard-stealth">
            <strong className="Monster__heading">Stealth </strong>
            {stealthText}
            {stealth.proficiency ? ` (${stealth.proficiency})` : ''}
            {stealth.note ? <RuleHost> <Markdown text={stealth.note} links={h.links} /></RuleHost> : null}
          </div>
        ) : null}

        <TextLine label="Description" text={h.description} links={h.links} />
        {h.disable ? <hr /> : null}
        <TextLine label="Disable" text={h.disable} links={h.links} />
        <TextLine label="Bypass" text={h.bypass} links={h.links} />

        <Defenses ac={h.ac} saves={saves} />
        {parts.map((p, i) => <Defenses key={i} name={p.name} ac={p.ac} saves={p.saves || []} />)}
        {hitpoints.length ? (
          <div className="Monster__hitpoints">
            {hitpoints.map((el, i) => (
              <React.Fragment key={i}>
                {i > 0 ? (parts.length ? '; ' : ', ') : ''}
                {el}
              </React.Fragment>
            ))}
          </div>
        ) : null}

        <ProtectionLine label="Immunities" items={immunities} />
        <ProtectionLine label="Weaknesses" items={weaknesses} />
        <ProtectionLine label="Resistances" items={resistances} />

        <Abilities abilities={opening} />
        <TextLine text={h.text} links={h.links} />

        {h.routine ? <hr /> : null}
        <TextLine label="Routine" text={h.routine} links={h.links} />
        {results.map(([key, label]) => (
          <div className="Monster__ability_success" key={key}>
            <RuleHost>
              <strong className="Monster__ability-label">{label}</strong>{' '}
              <Markdown text={h.routine_results[key]} links={h.links} />
            </RuleHost>
          </div>
        ))}
        <TextLine label="Speed" text={h.speed} links={h.links} />

        {attacks.length ? (
          <div className="Monster__offense">
            {attacks.map((a, i) => <HazardAttack key={i} attack={a} />)}
          </div>
        ) : null}

        <Abilities abilities={others} />

        {h.reset ? <hr /> : null}
        <TextLine label="Reset" text={h.reset} links={h.links} />
        <TextLine label="Special" text={h.special} links={h.links} />
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

const DEGREES = [
  ['critical_success', 'Critical Success'], ['success', 'Success'],
  ['failure', 'Failure'], ['critical_failure', 'Critical Failure'],
]

// The data keeps a hazard's poison or disease in pieces: its save and maximum duration
// are the hazard's, and a "(poison)" printed after a name is the ability's text.
const asPrinted = (ability, h) => {
  const traits = !ability.traits && /^\s*\(([^()]*)\)\s*$/.exec(ability.text || '')
  return {
    ...ability,
    ...(traits ? { text: null, traits: traits[1].split(', ').map((name) => ({ name })) } : {}),
    ...(ability.ability_type === 'affliction' ? {
      saving_throw: ability.saving_throw || h.saving_throw,
      maximum_duration: ability.maximum_duration || h.maximum_duration,
    } : {}),
  }
}

// A part's name goes in front of each of its own labels: "Pillar Hardness 12; Pillar HP 48".
const heading = (label, name) => <strong className="Monster__heading">{name ? `${name} ` : ''}{label} </strong>
const hardness = (o, name) => (o.hardness == null ? [] : [
  <span>{heading('Hardness', name)}{o.hardness}{o.hardness_note ? ` ${o.hardness_note}` : ''}</span>,
])
const hp = (o, name) => (o.hp == null ? [] : [
  <span>{heading('HP', name)}{o.hp}{o.bt != null ? ` (BT ${o.bt})` : ''}{o.hp_note ? ` ${o.hp_note}` : ''}</span>,
])
const partImmunities = (p) => (protections(p.immunities).length ? [
  <span>{heading('Immunities', p.name)}<Protections items={p.immunities} /></span>,
] : [])

function TextLine({ label, text, links }) {
  if (!text) return null
  return (
    <div className="Monster__hazard-text">
      <RuleHost>
        {label ? heading(label) : null}
        <Markdown text={text} links={links} />
      </RuleHost>
    </div>
  )
}

function Defenses({ name, ac, saves }) {
  if (ac == null && !saves.length) return null
  return (
    <div className="Monster__hazard-defense">
      {ac != null ? (
        <span className="Monster__ac">{heading('AC', name)}{ac}{saves.length ? '; ' : ''}</span>
      ) : name ? heading('', name) : null}
      {saves.map((s, i) => (
        <React.Fragment key={i}>
          {i > 0 ? ', ' : ''}
          <Save save={s} />
        </React.Fragment>
      ))}
    </div>
  )
}

function Abilities({ abilities }) {
  if (!abilities.length) return null
  return (
    <div className="Monster__abilities">
      {abilities.map((a, i) => <Ability key={i} ability={a} i={i} />)}
    </div>
  )
}

// One damage part, worded as the creature Attack words it. The data drops the book's
// punctuation around a note: a semicolon before "no multiple attack penalty", brackets
// around any other (533s).
const damageText = (d) => {
  const text = [d.formula, d.effect, d.persistent && 'persistent', d.splash && 'splash', d.damage_type].filter(Boolean).join(' ')
  if (!d.notes) return text
  return /^no multiple attack penalty/.test(d.notes) ? `${text}; ${d.notes}` : `${text} (${d.notes})`
}

// A hazard strike: hand-rendered rather than reusing the creature Attack leaf, which
// assumes a 3-entry multiple-attack-penalty bonus array. A hazard attacks once, so a
// single bonus must not render "+11 [undefined/undefined]".
function HazardAttack({ attack }) {
  const bonuses = (attack.bonus && Array.isArray(attack.bonus.bonuses) && attack.bonus.bonuses) || []
  const damage = Array.isArray(attack.damage) ? attack.damage : []
  const traits = Array.isArray(attack.traits) ? attack.traits : []
  const weapon = attack.weapon && attack.weapon !== attack.attack_type ? `${attack.weapon} ` : ''
  return (
    <div className="Monster__hazard-attack">
      <strong className="Monster__heading">{capitalize(attack.attack_type || attack.name || 'Attack')} </strong>
      {attack.action_type ? <Action name={attack.action_type.name} /> : null}
      {weapon}
      {bonuses.length ? signed(bonuses[0]) : ''}
      {traits.length ? ` (${inlineTraits(traits)})` : ''}
      {damage.length ? (
        <>
          {', '}
          <strong className="Monster__heading">Damage </strong>
          {damage.map(damageText).join(' plus ')}
        </>
      ) : null}
      {attack.note ? ` (${attack.note})` : ''}
    </div>
  )
}

const Protections = ({ items }) => items.map((p, i) => (
  <React.Fragment key={i}>
    {i > 0 ? ', ' : ''}
    <Protection protection={p} />
  </React.Fragment>
))

function ProtectionLine({ label, items }) {
  if (!items.length) return null
  return (
    <div className="Monster__protections">
      <RuleHost>
        <strong className="Monster__heading">{label} </strong>
        <Protections items={items} />
      </RuleHost>
    </div>
  )
}

const protections = (v) => (Array.isArray(v) ? v : [])
const signed = (n) => (typeof n === 'number' && n >= 0 ? `+${n}` : `${n}`)
const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

HazardStatBlock.propTypes = {
  data: PropTypes.object,
  onRoll: PropTypes.func,
  get: PropTypes.func, // as CreatureStatBlock's
}
HazardAttack.propTypes = { attack: PropTypes.object.isRequired }
ProtectionLine.propTypes = { label: PropTypes.string, items: PropTypes.array }
