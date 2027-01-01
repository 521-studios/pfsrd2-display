import React from 'react'
import Markdown from '../../shared/Markdown'
import RuleHost from '../../shared/RuleHost'
import Collapsible from '../../shared/Collapsible'
import { sectionParts } from '../sectionParts'
import Ability from './Ability'
import Action from './Action'
import { SectionSpells } from './Spells'
import { useDisplay } from '../../context/DisplayContext'
import { Line } from '../../entries/parts'
import { inlineTraits } from '../../shared/utils'

const Sidebar = ({ section, inSidebar }) => {
  const { sectionEnd, openSections } = useDisplay()
  // sidebar_heading is the book's type banner ("Related Creatures"); name is the sidebar's own title.
  const typeLabel = section.sidebar_heading !== section.name ? section.sidebar_heading : null
  const typeClass = section.sidebar_type ? ` Monster__sidebar--${section.sidebar_type}` : ''

  return (
    <div className={`Monster__sidebar${typeClass}`} data-section={section.name}>
      <Collapsible
        headerClassName="Monster__sidebar-heading"
        header={<>{typeLabel ? <span className="Monster__sidebar-type">{typeLabel}</span> : null}{section.name}</>}
        bodyClassName="Monster__sidebar-body"
        defaultOpen={inSidebar || openSections}
      >
        {section.text ? <RuleHost><Markdown text={section.text} links={section.links} /></RuleHost> : null}
        <SectionSpells section={section} />
        <Sections sections={section.sections} inSidebar />
        {sectionEnd?.(section)}
      </Collapsible>
    </div>
  )
}

// inSidebar: one press on the sidebar's title shows all of it, so its parts have no folds.
const Section = ({ section, isTopLevel, inSidebar }) => {
  if (!section) return null
  if (section.subtype === 'sidebar') return <Sidebar section={section} inSidebar={inSidebar} />
  return <ProseSection section={section} isTopLevel={isTopLevel} inSidebar={inSidebar} />
}

// `open` on a section starts it unfolded: a card sets it, the data never does.
const ProseSection = ({ section, isTopLevel, inSidebar }) => {
  const { monsterName, homebrew, sectionEnd, openSections } = useDisplay()
  const hasTitle = isTopLevel ? section.name !== monsterName : !!section.name

  const content = (
    <>
      {section.traits?.length ? <div className="Monster__entry-line">({inlineTraits(section.traits)})</div> : null}
      <Line parts={[['Usage', section.usage], ['Bulk', section.bulk], ['Activate', section.activate && <><Action name={section.action_type?.name} /> {section.activate}</>]]} />
      {sectionParts(section).map(({ text, ability }, i) => (ability ? (
        <div className="Monster__abilities" key={i}>
          <Ability ability={ability} i={i} />
          <Sections sections={ability.sections} inSidebar />
        </div>
      ) : (
        <div className={inSidebar ? undefined : `Monster__section-text${homebrew ? ' Monster__section-text--rules' : ''}`} key={i}>
          <RuleHost><Markdown text={text} links={section.links} /></RuleHost>
        </div>
      )))}
      <SectionSpells section={section} />
      {section.sections ? (
        <Sections sections={section.sections} inSidebar={inSidebar} />
      ) : null}
      {sectionEnd?.(section)}
    </>
  )

  if (inSidebar) {
    return (
      <div className="Monster__section" data-section={section.name}>
        {hasTitle ? <div className="Monster__sidebar-subheading">{section.name}</div> : null}
        {content}
      </div>
    )
  }

  return (
    <div className="Monster__section" data-section={section.name}>
      {hasTitle ? (
        <Collapsible headerClassName="Monster__section-title" header={section.name} defaultOpen={openSections || section.open}>{content}</Collapsible>
      ) : content}
    </div>
  )
}

const Sections = ({ sections, topLevel, inSidebar }) => {
  if (!sections || sections.length === 0) return null

  return (
    <div className="Monster__sections">
      {sections.map((s, i) => (
        <Section section={s} isTopLevel={topLevel} inSidebar={inSidebar} key={i} />
      ))}
    </div>
  )
}

export default Sections
