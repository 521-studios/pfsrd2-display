import React from 'react'
import Sections from '../creatures/components/Sections'
import Markdown from '../shared/Markdown'
import SourceLines from '../shared/SourceLines'
import { capitalize } from '../shared/utils'
import { Heading, Line, Prose, ordinal } from './parts'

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

// A versatile heritage's own page: what its people are like, before the heritage's rules.
function AncestryPage({ of: p }) {
  if (!p) return null
  return (
    <>
      {/* Aiuvarin's text starts with its summary. */}
      {p.text?.startsWith(p.summary) ? null : <Prose of={{ text: p.summary, links: p.links }} />}
      <Prose of={p} />
      <Bullets label="You Might..." of={p.you_might} />
      <Bullets label="Others Probably..." of={p.others_probably} />
      <Line parts={[['Edicts', p.edicts]]} />
      <Line parts={[['Anathema', p.anathema]]} />
      <Sections sections={p.sections} />
    </>
  )
}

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
        <AncestryPage of={e.ancestry_page} />
        {e.ancestry_page ? <Heading>{e.name} Heritage</Heading> : null}
      </>
    ),
    after: (e) => <Line parts={[['Edicts', e.edicts]]} />,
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
            <Prose of={e.apocryphal} />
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
