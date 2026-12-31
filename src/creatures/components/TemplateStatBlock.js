import React from 'react'
import Markdown from '../../shared/Markdown'
import RuleHost from '../../shared/RuleHost'
import Collapsible from '../../shared/Collapsible'
import Action from './Action'
import { SectionSpells } from './Spells'

// 'resistance/feed_hp' → 'Resistance/Feed HP', as the books head the column.
const columnHeading = (key) =>
  key.replace(/_/g, ' ').replace(/[a-z]+/g, (w) =>
    w === 'hp' ? 'HP' : w === 'to' || w === 'and' ? w : w[0].toUpperCase() + w.slice(1))

// The data's keys are alphabetical; the books print the level, then HP, then the rest.
const columnRank = (key) => (/^(starting_)?level$/.test(key) ? 0 : key.startsWith('hp_') ? 1 : 2)

export const AdjustmentsTable = ({ adjustments }) => {
  const keys = new Set((adjustments || []).flatMap(Object.keys))
  const columns = [...keys]
    .filter((key) => key !== 'type' && key !== 'subtype')
    .sort((a, b) => columnRank(a) - columnRank(b))
  if (!columns.some((key) => columnRank(key) > 0)) return null

  return (
    <table className="Monster__template-adjustments">
      <thead>
        <tr>
          {columns.map((col) => (
            <th key={col}>{columnHeading(col)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {adjustments.map((adj, i) => (
          <tr key={i}>
            {columns.map((col) => (
              <td key={col}>{adj[col] || '—'}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const TemplateAbility = ({ ability }) => {
  if (!ability) return null
  const action = ability.action_type || ability.action
  return (
    <div className="Monster__template-ability">
      <strong className="Monster__ability-name">{ability.name}</strong>
      {action ? <span>{' '}<Action name={action.name} /></span> : null}
      {ability.text ? <span>{' '}<Markdown text={ability.text} /></span> : null}
    </div>
  )
}

const plain = (text) => text.replace(/^- /, '').replace(/\s+/g, ' ').trim()
const sectionText = (sections) =>
  (sections || []).map((s) => `${s.text || ''}\n${sectionText(s.sections)}`).join('\n')

// What an entry's own text and sections print, so its rules aren't printed twice.
export const printedText = (entry) => `${entry.text || ''}\n${sectionText(entry.sections)}`

// Partition a template/family rules object for rendering: text-only change
// lines (concatenated so list items render as one <ul>), changes carrying
// their own embedded abilities, and the template-level ability pool
// (Catfolk's Low-Light Vision lives at mt.abilities, granted by a text-only
// "Add the following abilities." change — it must render even though no
// change embeds it). Lines and abilities that `printedBefore` already holds are left out (xaad).
export const partitionTemplateRules = (mt, printedBefore = '') => {
  const printed = plain(printedBefore)
  const changes = (mt && mt.changes) || []
  const textChanges = []
  const abilityChanges = []
  const links = []
  for (const c of changes) {
    if (c.abilities && c.abilities.length > 0) {
      abilityChanges.push(c)
    } else if (c.text && !printed.includes(plain(c.text))) {
      textChanges.push(c.text.split('\n').filter((line) => !line.trim() || !printed.includes(plain(line))).join('\n'))
      links.push(...(c.links || []))
    }
  }
  return {
    combinedText: textChanges.join('\n'),
    links,
    abilityChanges,
    poolAbilities: ((mt && mt.abilities) || []).filter((a) => !printedBefore.includes(`**${a.name}**`)),
  }
}

export const TemplateSections = ({ sections }) => {
  // Creation-section prose carries instructions that live outside changes
  // (Experimental Cryptid's "Increase the creature's level by 1 and change
  // its statistics as follows." sits in the section text before the list).
  // Render name + text recursively; section ability pools render via the
  // changes/pool path, not here.
  if (!sections || sections.length === 0) return null
  return (
    <div className="Monster__template-sections">
      {sections.map((sec, i) => (
        <div key={i} className="Monster__template-section">
          {sec.name ? <div className="Monster__section-title">{sec.name}</div> : null}
          {sec.text ? <Markdown text={sec.text} /> : null}
          <SectionSpells section={sec} />
          <TemplateSections sections={sec.sections} />
        </div>
      ))}
    </div>
  )
}

// Exported for render tests: TemplateStatBlock's body sits in a collapsed
// Collapsible, which a static render can't open.
// `AbilityView` draws one ability; the rules cards pass the full one, with trigger and effect.
export const TemplateChanges = ({ combinedText, links, abilityChanges, poolAbilities, AbilityView = TemplateAbility }) => {
  const hasPool = poolAbilities && poolAbilities.length > 0
  if (!combinedText && abilityChanges.length === 0 && !hasPool) return null

  return (
    <div className="Monster__template-changes">
      {combinedText ? <RuleHost><Markdown text={combinedText} links={links} /></RuleHost> : null}
      {hasPool ? (
        // Template-level ability pool (Catfolk's Low-Light Vision): the
        // granting instruction is one of the text changes above ("Add the
        // following abilities."), so the pool renders directly under the
        // combined text, matching the published layout.
        <div className="Monster__template-abilities">
          {poolAbilities.map((a, i) => (
            <AbilityView ability={a} key={i} />
          ))}
        </div>
      ) : null}
      {abilityChanges.map((c, i) => (
        <div key={i} className="Monster__template-change">
          <RuleHost><Markdown text={c.text || '- Add the following abilities.'} links={c.links} /></RuleHost>
          <div className="Monster__template-abilities">
            {c.abilities.map((a, j) => (
              <AbilityView ability={a} key={j} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

const TemplateStatBlock = ({ template }) => {
  if (!template) return null

  // Families are the remastered rules carrier for several transforms and
  // apply through the same endpoint — render their rules identically.
  const mt = template.monster_template || template.monster_family
  const rules = partitionTemplateRules(mt, printedText(template))

  return (
    <div className="Monster__template">
      <Collapsible headerClassName="Monster__template-title" header={`${template.name} ${template.monster_family ? 'Family' : 'Template'}`} bodyClassName="Monster__template-body">
        {template.text ? (
          <div className="Monster__template-description">
            <Markdown text={template.text} />
          </div>
        ) : null}
        <TemplateSections sections={template.sections} />
        <TemplateChanges {...rules} />
        {/* A family's own text already prints its table (all 16 that have one). */}
        <AdjustmentsTable adjustments={template.monster_template?.adjustments} />
        {template.sources && template.sources.length > 0 ? (
          <div className="Monster__template-source">
            Source: {template.sources[0].name}
            {template.sources[0].page ? `, pg. ${template.sources[0].page}` : ''}
          </div>
        ) : null}
      </Collapsible>
    </div>
  )
}

export default TemplateStatBlock
