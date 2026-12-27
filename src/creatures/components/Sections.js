import React from 'react'
import Markdown from '../../shared/Markdown'
import Collapsible from '../../shared/Collapsible'
import Ability from './Ability'
import { SectionSpells } from './Spells'
import { useDisplay } from '../../context/DisplayContext'

const Sidebar = ({ section, inSidebar }) => {
  const { sectionEnd } = useDisplay()
  // sidebar_heading is the book's type banner ("Related Creatures"); name is the sidebar's own title.
  const typeLabel = section.sidebar_heading !== section.name ? section.sidebar_heading : null
  const typeClass = section.sidebar_type ? ` Monster__sidebar--${section.sidebar_type}` : ''

  return (
    <div className={`Monster__sidebar${typeClass}`} data-section={section.name}>
      <Collapsible
        headerClassName="Monster__sidebar-heading"
        header={<>{typeLabel ? <span className="Monster__sidebar-type">{typeLabel}</span> : null}{section.name}</>}
        bodyClassName="Monster__sidebar-body"
        defaultOpen={inSidebar}
      >
        {section.text ? <Markdown text={section.text} links={section.links} /> : null}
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

const ProseSection = ({ section, isTopLevel, inSidebar }) => {
  const { monsterName, sectionEnd } = useDisplay()
  const hasTitle = isTopLevel ? section.name !== monsterName : !!section.name

  // The parser lifts abilities out of a section but leaves them printed in its text, under
  // their bold name. The text has them already, so only the others are drawn after it.
  const abilities = section.abilities?.filter((a) => !section.text?.includes(`**${a.name}**`))

  const content = (
    <>
      {section.text ? (
        <div className={inSidebar ? undefined : 'Monster__section-text'}>
          <Markdown text={section.text} links={section.links} />
        </div>
      ) : null}
      <SectionSpells section={section} />
      {abilities && abilities.length > 0 ? (
        <div className="Monster__abilities">
          {abilities.map((a, i) => (
            <Ability ability={a} i={i} key={i} />
          ))}
        </div>
      ) : null}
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
        <Collapsible headerClassName="Monster__section-title" header={section.name}>{content}</Collapsible>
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
