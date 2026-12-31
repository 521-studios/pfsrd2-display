import React from 'react'
import Ability from '../creatures/components/Ability'
import Action from '../creatures/components/Action'
import Sections from '../creatures/components/Sections'
import { AdjustmentsTable, TemplateChanges, TemplateSections, partitionTemplateRules, printedText } from '../creatures/components/TemplateStatBlock'
import Markdown from '../shared/Markdown'
import SourceLines from '../shared/SourceLines'
import { capitalize, damageText, inlineTraits } from '../shared/utils'
import { Degrees, Heading, Line, Prose, ordinal } from './parts'

// What EntryCard needs to know of each game-obj: `label` names it on the card, `body` is
// where its rules are in the document, and `before` / `after` draw the lines only it has,
// around the entry's text. The lines every kind shares are in EntryCard.

// A line that lists other entries: "Domains cities, earth, travel". An item is a link, or
// has one in `link`.
const List = ({ label, of, join = ', ' }) => (
  <Line parts={[[label, (of || []).map((x) => x.name).join(join)]]} links={(of || []).map((x) => x.link || x)} />
)

const Bullets = ({ label, of }) => (of && of.length ? (
  <>
    <Heading>{label}</Heading>
    <ul>{of.map((t, i) => <li key={i}><Markdown text={t} /></li>)}</ul>
  </>
) : null)

// "can choose holy or unholy", "must choose holy", "none"
const sanctification = (s) => {
  if (!s) return null
  const words = s.options && s.options.length ? `${s.choice} choose ${s.options.join(' or ')}` : s.choice
  return s.note ? `${words} (${s.note})` : words
}

const spellsByRank = (spells) => (spells || [])
  .map(({ level, spell, note }) => `${ordinal(level)}: ${spell.name}${note ? ` (${note})` : ''}`)
  .join(', ')

const withNote = (words, note) => (words && note ? `${words} (${note})` : words)

function Devotees({ of: b }) {
  if (!b) return null
  return (
    <>
      <Heading>Devotee Benefits</Heading>
      <Line parts={[['Divine Attribute', withNote((b.divine_attribute || []).join(' or '), b.divine_attribute_note)]]} />
      <List label="Divine Font" of={b.divine_font} join=" or " />
      <Line parts={[['Divine Sanctification', sanctification(b.divine_sanctification)]]} />
      <List label="Divine Skill" of={b.divine_skill} join=" or " />
      <Line parts={[['Favored Weapon', withNote((b.favored_weapon || []).map((w) => w.name).join(' or '), b.favored_weapon_note)]]} links={b.favored_weapon} />
      <List label="Domains" of={b.domains} />
      <List label="Alternate Domains" of={b.alternate_domains} />
      <Line parts={[['Cleric Spells', spellsByRank(b.cleric_spells)]]} links={(b.cleric_spells || []).map((c) => c.spell)} />
      <Line parts={[['Special', b.special]]} links={b.links} />
    </>
  )
}

function Intercession({ of: d }) {
  if (!d) return null
  return (
    <>
      <Heading>Divine Intercession</Heading>
      <Prose of={d} />
      {['boon', 'curse'].flatMap((what) => ['minor', 'moderate', 'major'].map((size) => (
        <Line key={size + what} parts={[[`${capitalize(size)} ${capitalize(what)}`, d[`${size}_${what}`]]]} links={d.links} />
      )))}
      <SourceLines sources={d.sources} />
    </>
  )
}

// An affliction's save, durations and stages.
export const AfflictionLines = ({ of: e }) => (
  <>
    <Line parts={[['Saving Throw', (e.saving_throw || []).map((s) => s.text).join(', ')], ['Maximum Duration', e.maximum_duration], ['Duration', e.duration]]} />
    <Line parts={(e.stages || []).map((s) => [s.name, s.text])} links={e.links} />
  </>
)

// An action an ability grants, printed in full under it: Vishkanya's Envenom has its own stages.
const EntryAction = ({ of: a }) => (
  <>
    <div className="Monster__abilities"><Ability ability={{ ...a, saving_throw: undefined, stages: undefined, maximum_duration: undefined }} /></div>
    <AfflictionLines of={a} />
  </>
)

export const Abilities = ({ of }) => (of.abilities || []).map((a, i) => (
  <React.Fragment key={i}>
    <div className="Monster__abilities"><Ability ability={a} i={i} /></div>
    <Sections sections={a.sections} />
    {(a.abilities || []).map((inner, j) => <EntryAction key={j} of={inner} />)}
  </React.Fragment>
))

// What an ancestry, a versatile heritage or a class is like, around its text. Aiuvarin's text
// starts with its summary.
const Summary = ({ of: p }) => (p.text?.startsWith(p.summary) ? null : <Prose of={{ text: p.summary, links: p.links }} />)

const Outlook = ({ of: p }) => (
  <>
    <Bullets label="You Might..." of={p.you_might} />
    <Bullets label="Others Probably..." of={p.others_probably} />
    <Line parts={[['Edicts', p.edicts]]} />
    <Line parts={[['Anathema', p.anathema]]} />
  </>
)

const AncestryPage = ({ of: p }) => (
  <>
    <Summary of={p} />
    <Prose of={p} />
    <Outlook of={p} />
    <Sections sections={p.sections} />
  </>
)

// Sections gained at a level say so: "Blood Magic (level 3)".
export const levelled = (sections) => sections?.map((s) => (s.level ? { ...s, name: `${s.name} (level ${s.level})` } : s))

const names = (list) => (list || []).map((x) => (x.modifiers?.length ? `${x.name} (${names(x.modifiers)})` : x.name)).join(', ')

const hitPoints = (a) => a.hit_points ?? a.hit_points_by_size?.map((h) => `${h.hit_points} (${h.sizes.join(' or ')})`).join(', ')

const boosts = ({ attributes = [], free = 0 }) => [...attributes, ...Array(free).fill('Free')].join(', ')

function AncestryStats({ of: a }) {
  const senses = a.senses || []
  return (
    <>
      <Line parts={[['Hit Points', String(hitPoints(a) ?? '')]]} />
      <Line parts={[['Size', withNote(a.sizes?.join(' or '), a.size_note)], ['Speed', names(a.speed?.movement) || a.speed_note]]} />
      <Line parts={[['Attribute Boosts', a.attribute_boosts && boosts(a.attribute_boosts)], ['Attribute Flaw', a.attribute_flaws?.join(', ')]]} />
      <List label="Languages" of={a.languages?.granted} />
      <Prose of={a.languages?.additional} />
      {senses.map((n, i) => <Line key={i} parts={[[n.name, n.text || ' ']]} links={n.links} />)}
      <Abilities of={a} />
    </>
  )
}

const PROFICIENCIES = [
  ['perception', 'Perception'], ['saving_throws', 'Saving Throws'], ['skills', 'Skills'], ['attacks', 'Attacks'],
  ['defenses', 'Defenses'], ['class_dc', 'Class DC'], ['spells', 'Spells'],
]

// Markdown, so a wide table scrolls inside the card as the ones in rules text do.
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n')

function ClassRules({ of: c }) {
  const slots = c.spell_slots
  const ranks = slots ? Object.keys(slots.rows[0].slots).sort((a, b) => a - b) : []
  return (
    <>
      <Line parts={[['Key Attribute', c.key_attribute?.text]]} />
      <Line parts={[['Hit Points', c.hit_points && `${c.hit_points.value} plus your Constitution modifier. ${c.hit_points.text}`]]} />
      {(c.roleplaying || []).map((r, i) => <Line key={i} parts={[[r.name, r.text]]} links={r.links} />)}
      <Outlook of={c} />
      <Heading>Initial Proficiencies</Heading>
      <Prose of={c.proficiencies} />
      {PROFICIENCIES.map(([key, label]) => (
        <Line key={key} parts={[[label, (c.proficiencies?.[key] || []).map((p) => `${capitalize(p.rank)} in ${p.name}`).join('; ')]]} links={(c.proficiencies?.[key] || []).flatMap((p) => p.links || [])} />
      ))}
      {c.advancement ? (
        <>
          <Heading>Class Advancement</Heading>
          <Prose of={{ text: table(['Level', 'Class Features'], c.advancement.levels.map((l) => [l.level, l.features.join(', ')])) }} />
          <Prose of={c.advancement} />
        </>
      ) : null}
      {slots ? (
        <>
          <Heading>Spells per Day</Heading>
          <Prose of={{ text: table(['Level', 'Cantrips', ...ranks.map((r) => ordinal(Number(r)))], slots.rows.map((r) => [r.level, r.cantrips, ...ranks.map((n) => r.slots[n])])) }} />
          <Prose of={{ text: slots.footnote?.replace(/^\*/, '\\*') }} />
        </>
      ) : null}
      <Sections sections={[c.key_terms, ...levelled(c.features || []), ...(c.sidebars || [])].filter(Boolean)} />
    </>
  )
}

// "Launch (attack) 5d6 bludgeoning, DC 18 Reflex, single target": a siege weapon's plain words
// where a creature's ability has structured damage.
const plainAttack = ({ damage, saving_throw: save, target, ...a }) => (
  typeof damage === 'string' || target ? { ...a, text: [[damage, save?.text, target].filter(Boolean).join(', '), a.text].filter(Boolean).join('. ') } : { ...a, damage, saving_throw: save }
)

// A vehicle or a siege weapon, in the order the books print them.
function Machine({ of: e }) {
  const { statistics: s = {}, defense: d = {}, offense: o = {} } = e
  const hp = d.hitpoints || {}
  const saves = Object.entries(d.saves || {}).filter(([, v]) => v?.value != null)
  const signed = (n) => (n < 0 ? String(n) : `+${n}`)
  return (
    <>
      <Line parts={[['Usage', s.usage && withNote(s.usage.text, names(s.usage.modifiers))], ['Bulk', e.bulk?.text]]} />
      <Line parts={[['Space', s.space]]} />
      <Line parts={[['Crew', s.crew], ['Passengers', s.passengers], ['Proficiency', s.proficiency]]} />
      <Line parts={[['Piloting Check', s.piloting_check?.text]]} links={s.piloting_check?.links} />
      <hr />
      <Line parts={[['AC', d.ac != null && String(d.ac)], ...saves.map(([k, v]) => [capitalize(k), signed(v.value)])]} />
      <Line parts={[
        ['Hardness', String(hp.hardness ?? d.hardness ?? '')],
        ['HP', hp.hp != null && withNote(String(hp.hp), hp.break_threshold && `BT ${hp.break_threshold}`)],
        ['Immunities', names(hp.immunities || d.immunities)],
        ['Weaknesses', (d.weaknesses || []).map((w) => withNote([w.name, w.value].filter((x) => x != null).join(' '), names(w.modifiers))).join(', ')],
      ]} links={(d.weaknesses || []).flatMap((w) => [w.link, ...(w.modifiers || []).flatMap((m) => m.links || [])].filter(Boolean))} />
      <hr />
      <Line parts={[['Speed', names((o.speed || d.speed)?.movement)]]} />
      <Line parts={[['Collision', o.collision]]} />
      <Line parts={[['Ammunition', o.ammunition && withNote(o.ammunition.text, names(o.ammunition.modifiers))]]} links={o.ammunition?.links} />
      {(o.offensive_abilities || []).map((a, i) => <CardAbility key={i} ability={plainAttack(a)} />)}
      {(e.variants || []).map((v, i) => <Line key={i} parts={[[`${capitalize(v.name)} (level ${v.level})`, [v.price?.text, v.text].filter(Boolean).join('. ')]]} />)}
    </>
  )
}

const CardAbility = ({ ability }) => <div className="Monster__abilities"><Ability ability={ability} /></div>

const machine = (label) => ({
  label,
  body: 'stat_block',
  before: (e) => <Line parts={[['Price', e.price?.text]]} />,
  after: (e) => <Machine of={e} />,
})

// "scent (imprecise, 30 feet)"
const sense = (s) => withNote(s.name, [names(s.modifiers), s.range?.text, names(s.range?.modifiers)].filter(Boolean).join(', '))
// "cold 5", or "fire equal to its level"
const protections = (list) => (list || []).map((p) => [p.name, p.value ?? (p.level_value && (p.level_value.times === 1 ? 'equal to its level' : `equal to ${p.level_value.times} × its level`))].filter((x) => x != null).join(' ')).join(', ')
const linksOf = (list) => (list || []).flatMap((x) => [x.link, ...(x.links || []), ...(x.modifiers || []).flatMap((m) => m.links || [])].filter(Boolean))

// An animal companion, in the books' order: what it is, its numbers, then what it does for you.
function Companion({ of: c }) {
  const signed = (n) => (n < 0 ? String(n) : `+${n}`)
  return (
    <>
      <List label="Base Companion" of={c.base_companion && [c.base_companion]} />
      <Line parts={[['Size', c.sizes?.join(' or ')]]} />
      {(c.attacks || []).map((a, i) => (
        <Line key={i} parts={[
          [capitalize(a.attack_type), <><Action name={a.action_type?.name} />{withNote(a.weapon, inlineTraits(a.traits || []))}</>],
          ['Damage', (a.damage || []).map((d, j) => `${j ? ` ${d.joiner || 'plus'} ` : ''}${withNote(d.effect || damageText({ ...d, notes: null }), d.notes)}`).join('')],
        ]} />
      ))}
      <Line parts={ATTRIBUTES.filter((k) => c[k] != null).map((k) => [capitalize(k), signed(c[k])])} />
      <Line parts={[['Hit Points', c.hit_points != null && String(c.hit_points)], ['Immunities', protections(c.immunities)], ['Resistances', protections(c.resistances)], ['Weaknesses', protections(c.weaknesses)]]} links={linksOf([...(c.immunities || []), ...(c.resistances || []), ...(c.weaknesses || [])])} />
      <Line parts={[[c.skills?.length > 1 ? 'Skills' : 'Skill', (c.skills || []).map((s) => withNote(s.name, names(s.modifiers))).join(', ')]]} links={linksOf(c.skills)} />
      <Line parts={[['Senses', (c.senses || []).map(sense).join(', ')]]} links={linksOf(c.senses)} />
      <Line parts={[['Speed', names(c.speed?.movement)]]} />
      {(c.automatic_abilities || []).map((a, i) => <CardAbility key={i} ability={a} />)}
      {(c.special || []).map((s, i) => (s.name
        ? <CardAbility key={i} ability={s} />
        : <Line key={i} parts={[['Special', s.text]]} links={s.links} />))}
      {c.mount ? <Line parts={[['Special', c.mount.level ? `mount (level ${c.mount.level})` : 'mount']]} links={[c.mount.link].filter(Boolean)} /> : null}
      <Line parts={[['Support Benefit', c.support_benefit?.text]]} links={c.support_benefit?.links} />
      {c.advanced_maneuver ? <><Heading>Advanced Maneuver</Heading><CardAbility ability={c.advanced_maneuver} /></> : null}
    </>
  )
}
const ATTRIBUTES = ['str', 'dex', 'con', 'int', 'wis', 'cha']

const companion = { label: 'Animal Companion', body: 'animal_companion', after: (e) => <Companion of={e} /> }

// "Savage" and the like: what a companion becomes.
const advancement = {
  label: (e) => (e.kind === 'specialization' ? 'Companion Specialization' : 'Advanced Companion'),
  body: 'companion_advancement',
  before: (e) => { const r = e.companion_requirement; return r && !e.text?.includes(r.text) ? <Line parts={[['Requirement', r.text]]} links={r.links || (r.link && [r.link])} /> : null },
}

const hasSpells = (sections) => sections?.some((s) => s.spells || hasSpells(s.sections))

// The older dragons' spells, by age: the data has them only in the choice that adds them
// ("Spellcaster: Young White Dragon"), not in a section as for the newer ones.
function SpellChoices({ of, data }) {
  if (hasSpells(data.sections)) return null
  const options = (of?.changes || []).flatMap((c) => c.effects || []).flatMap((f) => f.selection?.options || [])
    .filter((o) => o.name?.startsWith('Spellcaster: ')) // Divine Warden's are worked out per level; its text has them
  return (
    <TemplateSections sections={options.map((o) => ({
      name: o.name.slice('Spellcaster: '.length),
      spells: (o.effects || []).map((f) => f.item?.spells).filter(Boolean),
    }))} />
  )
}

// The rules a template or a family changes a creature by. Changes that its sections print aren't repeated.
const TemplateRules = ({ of, data }) => (
  <div className="Monster__entry-rules">
    <TemplateChanges {...partitionTemplateRules(of, printedText(data))} AbilityView={CardAbility} />
    <SpellChoices of={of} data={data} />
  </div>
)

const subclass = {
  label: (e) => e.kind,
  body: 'subclass',
  before: (e) => <Line parts={[['Class', e.class]]} />,
}
const SUBCLASSES = [
  'Innovations', 'Ways', 'HuntersEdge', 'ArcaneSchools', 'ArcaneThesis', 'Rackets', 'Bloodlines', 'Patrons', 'Mysteries',
  'Instincts', 'DruidicOrders', 'Eidolons', 'Causes', 'Styles', 'Muses', 'Methodologies', 'HybridStudies', 'ResearchFields',
  'Elements', 'ConsciousMinds', 'SubconsciousMinds', 'Doctrines', 'Practices',
]

const facts = (e) => (e.sections || []).slice(0, (e.sections || []).findIndex((s) => s.name === 'Eidolon Abilities') + 1)

const domainSpells = (d) => [
  <List key="first" label="Domain Spell" of={d.domain_spell && [d.domain_spell]} />,
  <List key="advanced" label="Advanced Domain Spell" of={d.advanced_domain_spell && [d.advanced_domain_spell]} />,
]

export const KINDS = {
  Feats: { label: 'Feat', body: 'feat' },
  Actions: { label: 'Action', body: 'action' },
  Traits: { label: 'Trait' },
  MonsterAbilities: { label: 'Monster Ability' },
  WeaponGroups: { label: 'Weapon Group' },
  ArmorGroups: { label: 'Armor Group' },

  Backgrounds: {
    label: 'Background',
    body: 'background',
    before: (e) => <Line parts={[['Region', e.region]]} />,
    after: (e) => (
      <>
        <Prose of={e.attribute_boosts} />
        <Prose of={e.benefits} />
        {(e.options || []).map((o, i) => <Line key={i} parts={[[o.name, o.text]]} links={o.links} />)}
        <Line parts={[['Connection', e.connection]]} />
        <Line parts={[['Reputation Points', e.reputation_points]]} />
      </>
    ),
  },

  Heritages: {
    label: 'Heritage',
    body: 'heritage',
    traits: (e) => [...(e.traits || []), ...(e.ancestry_page?.traits || []).filter((t) => !e.traits?.some((x) => x.name === t.name))],
    before: (e) => (
      <>
        <List label="Ancestry" of={e.ancestry && [e.ancestry]} />
        {e.ancestry_page ? <><AncestryPage of={e.ancestry_page} /><Heading>{e.name} Heritage</Heading></> : null}
      </>
    ),
    after: (e) => <Line parts={[['Edicts', e.edicts]]} />,
  },

  Ancestries: {
    label: 'Ancestry',
    body: 'ancestry',
    abilitiesFirst: true, // with its numbers, as in the book's sidebar
    before: (e) => <><AncestryStats of={e} /><hr /><Summary of={e} /></>,
    after: (e) => <Outlook of={e} />,
  },

  Classes: {
    label: 'Class',
    body: 'class',
    before: (e) => <Summary of={e} />,
    after: (e) => <ClassRules of={e} />,
  },

  // How it changes the class, printed open, then the features it gives, folded as a class's are.
  Archetypes: {
    label: (e) => (e.category === 'class' ? 'Class Archetype' : 'Archetype'),
    body: 'archetype',
    after: (e) => (
      <>
        <List label="Dedication" of={e.dedication && [e.dedication]} />
        {(e.adjustments || []).map((a, i) => (
          <React.Fragment key={i}>
            {a.name ? <Heading>{a.name}</Heading> : null}
            <Prose of={a} />
            <Degrees of={a} />
            <Sections sections={a.sections} />
          </React.Fragment>
        ))}
      </>
    ),
  },

  ...Object.fromEntries(SUBCLASSES.map((k) => [k, subclass])),
  Eidolons: {
    ...subclass,
    // Its short facts, which the data has as sections: Size, Speed and the rest, as lines.
    after: (e) => facts(e).map((s) => <Line key={s.name} parts={[[s.name, s.text]]} links={s.links} />),
    folded: (e) => (e.sections || []).slice(facts(e).length),
  },

  AnimalCompanions: companion,
  UniqueCompanions: companion,
  AdvancedCompanions: advancement,
  SpecializedCompanions: advancement,

  Vehicles: machine('Vehicle'),
  SiegeWeapons: machine('Siege Weapon'),

  MonsterTemplates: {
    label: 'Template',
    sections: TemplateSections, // the template's own rules, so never folded
    end: (e, data) => (
      <>
        <TemplateRules of={data.monster_template} data={data} />
        <AdjustmentsTable adjustments={data.monster_template?.adjustments} />
      </>
    ),
  },

  MonsterFamilies: {
    label: 'Family',
    // "Creating a Vampire" has the first steps of the changes listed under it, so it starts open.
    sections: ({ sections, of }) => <Sections sections={of.monster_family?.changes ? sections?.map((s) => ({ ...s, open: /^(Creat|Build)ing /.test(s.name) })) : sections} />,
    end: (e, data) => <TemplateRules of={data.monster_family} data={data} />, // its text prints its table
  },

  Deities: {
    label: 'Deity',
    body: 'deity',
    after: (e) => (
      <>
        <List label="Category" of={e.category && [e.category]} />
        <List label="Pantheons" of={e.pantheons} />
        <List label="Pantheon Members" of={e.pantheon_members} />
        <List label="Covenant Members" of={e.covenant_members} />
        <Line parts={[['Edicts', e.edicts]]} links={e.links} />
        <Line parts={[['Anathema', e.anathema]]} links={e.links} />
        <Line parts={[['Areas of Concern', e.areas_of_concern]]} />
        <Line parts={[['Alignment', e.alignment], ['Follower Alignments', withNote((e.follower_alignments || []).join(', '), e.follower_alignments_note)]]} />
        <Line parts={[['Religious Symbol', e.religious_symbol]]} />
        <Line parts={[['Sacred Animal', e.sacred_animal]]} />
        <Line parts={[['Sacred Colors', e.sacred_colors]]} />
        <Devotees of={e.devotee_benefits} />
        <List label="Related Feats" of={e.feats} />
        <Intercession of={e.divine_intercession} />
      </>
    ),
  },

  DeityCategories: {
    label: 'Deity Category',
    body: 'deity_category',
    after: (e) => <List label="Deities" of={e.members} />,
  },

  Domains: {
    label: 'Domain',
    body: 'domain',
    after: (e) => (
      <>
        {domainSpells(e)}
        <List label="Deities" of={e.deities} />
        {e.apocryphal ? (
          <>
            <Heading>Apocryphal Domain Spells</Heading>
            {/* The data ends with its website's own link text (nsg7p). */}
            <Prose of={{ ...e.apocryphal, text: e.apocryphal.text?.replace(/\s*Click here for the full rules[^\n]*$/, '') }} />
            {domainSpells(e.apocryphal)}
            <SourceLines sources={e.apocryphal.sources} />
          </>
        ) : null}
      </>
    ),
  },

  Languages: {
    label: 'Language',
    body: 'language',
    before: (e) => <Line parts={[[e.regions?.length > 1 ? 'Regions' : 'Region', (e.regions || []).join(', ')]]} />,
  },

  Planes: {
    label: (e) => e.plane_type || 'Plane',
    body: 'plane',
    before: (e) => (
      <>
        <Line parts={[['Category', e.category], ['Alignment', e.alignment]]} />
        {e.divinities_unknown ? <Line parts={[['Divinities', 'unknown']]} /> : <List label="Divinities" of={e.divinities} />}
        <List label="Native Inhabitants" of={e.native_inhabitants} />
      </>
    ),
  },
}
