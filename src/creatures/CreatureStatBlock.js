import React, { useMemo } from 'react'
import PropTypes from 'prop-types'
import { DisplayProvider } from '../context/DisplayContext'
import { buildChangedPaths } from '../shared/patches'
import KeepFocus from './KeepFocus'
import CreatureStatBlockV1_2 from './CreatureStatBlockV1_2'
import CreatureStatBlockV1_3 from './CreatureStatBlockV1_3'

// Only 1.2 and older data (which may have no version) needs the old renderer. Newer
// versions, 1.5 (both aonid and corpus) included, get the current one.
const rendererFor = ({ schema_version }) =>
  parseFloat(schema_version) >= 1.3 ? CreatureStatBlockV1_3 : CreatureStatBlockV1_2

// fc82.111: the offensive actions a character has crossed out (labs.md section 7), as JSON pointers.
// They keep their numbers in the stat block. An imported file can hold anything, so nothing is assumed.
const crossedOut = (data) => {
  const crossed = data.character?.crossed
  return new Set(Array.isArray(crossed) ? crossed.flatMap((c) => c?.strikes ?? []) : [])
}

const CreatureStatBlock = ({ data, patches, appliedTemplates, onRoll, onLoadMonster, onOpenLink, get, editLabel, onEdit, editSpan, editNote, editing, sectionEnd, openSections, imageBaseUrl }) => {
  if (!data) { return null }

  const changedPaths = useMemo(() => buildChangedPaths(patches, data), [patches, data])

  const contextValue = {
    onRoll: onRoll || null,
    onLoadMonster: onLoadMonster || null,
    onOpenLink: onOpenLink || null,
    get: get || null,
    edition: data.edition || null,
    editLabel: editLabel || null,
    onEdit: onEdit || null,
    editSpan: editSpan || null,
    editNote: editNote || null,
    editing: editing || null,
    sectionEnd: sectionEnd || null,
    openSections: Boolean(openSections),
    imageBaseUrl: imageBaseUrl || '',
    monsterName: data.name || '',
    homebrew: !data['game-id'] && data.aonid == null, // every published creature has one
    changedPaths,
    crossed: crossedOut(data),
    appliedTemplates: appliedTemplates || null,
  }

  const Renderer = rendererFor(data)

  return (
    <DisplayProvider value={contextValue}>
      <KeepFocus>
        <Renderer data={data} />
      </KeepFocus>
    </DisplayProvider>
  )
}

CreatureStatBlock.propTypes = {
  data: PropTypes.object, // a creature entry, or a character's whole json: `character` says what's crossed out. null renders nothing
  patches: PropTypes.array, // merged template patch groups → change-highlighting
  appliedTemplates: PropTypes.array,
  onRoll: PropTypes.func, // ({ type, label, ... }) => void; presence makes numbers roll buttons
  onLoadMonster: PropTypes.func, // (gameId) => void
  onOpenLink: PropTypes.func, // (link) => void; not used when get is passed
  get: PropTypes.func, // (path) => Promise<json>, from pfsrd2-data-api; linked rules open in place
  editLabel: PropTypes.func, // (path) => string | null; a label makes the value editable
  onEdit: PropTypes.func, // (path) => void
  editSpan: PropTypes.func, // (path) => { field, start, end } | null
  editNote: PropTypes.func, // (path) => 'check its numbers' | null
  editing: PropTypes.string, // the path whose editor is open
  sectionEnd: PropTypes.func, // (section) => a node to end that section or sidebar with, once it's open | null
  openSections: PropTypes.bool, // its own sections and sidebars start open, for paper; the family's and templates' stay folded
  imageBaseUrl: PropTypes.string,
}

export default CreatureStatBlock
