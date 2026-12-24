import React, { useMemo } from 'react'
import PropTypes from 'prop-types'
import { DisplayProvider } from '../context/DisplayContext'
import { buildChangedPaths } from '../shared/patches'
import KeepFocus from './KeepFocus'
import CreatureStatBlockV1_2 from './CreatureStatBlockV1_2'
import CreatureStatBlockV1_3 from './CreatureStatBlockV1_3'

const getSchemaVersion = (data) => {
  if (data.schema_version) {
    return String(data.schema_version)
  }
  // Default to 1.2 for legacy data
  return '1.2'
}

const CreatureStatBlock = ({ data, patches, appliedTemplates, onRoll, onLoadMonster, onOpenLink, editLabel, onEdit, editSpan, editNote, editing, imageBaseUrl }) => {
  if (!data) { return null }

  const changedPaths = useMemo(() => buildChangedPaths(patches, data), [patches, data])

  const contextValue = {
    onRoll: onRoll || null,
    onLoadMonster: onLoadMonster || null,
    onOpenLink: onOpenLink || null,
    editLabel: editLabel || null,
    onEdit: onEdit || null,
    editSpan: editSpan || null,
    editNote: editNote || null,
    editing: editing || null,
    imageBaseUrl: imageBaseUrl || '',
    monsterName: data.name || '',
    changedPaths,
    appliedTemplates: appliedTemplates || null,
  }

  const version = getSchemaVersion(data)
  let Renderer

  if (version.startsWith('1.3') || version.startsWith('1.4')) {
    Renderer = CreatureStatBlockV1_3
  } else {
    Renderer = CreatureStatBlockV1_2
  }

  return (
    <DisplayProvider value={contextValue}>
      <KeepFocus>
        <Renderer data={data} />
      </KeepFocus>
    </DisplayProvider>
  )
}

CreatureStatBlock.propTypes = {
  data: PropTypes.object, // a creature entry; null renders nothing
  patches: PropTypes.array, // merged template patch groups → change-highlighting
  appliedTemplates: PropTypes.array,
  onRoll: PropTypes.func, // ({ type, label, ... }) => void; presence makes numbers roll buttons
  onLoadMonster: PropTypes.func, // (gameId) => void
  onOpenLink: PropTypes.func, // (link) => void
  editLabel: PropTypes.func, // (path) => string | null; a label makes the value editable
  onEdit: PropTypes.func, // (path) => void
  editSpan: PropTypes.func, // (path) => { field, start, end } | null
  editNote: PropTypes.func, // (path) => 'check its numbers' | null
  editing: PropTypes.string, // the path whose editor is open
  imageBaseUrl: PropTypes.string,
}

export default CreatureStatBlock
