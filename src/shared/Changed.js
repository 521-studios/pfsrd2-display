import React from 'react'
import { DisplayProvider, useChangeSources, useDisplay, useIsAdded, useIsChanged } from '../context/DisplayContext'

// The consumer's edit button (editLabel, onEdit) around a value. injectEdits in Markdown.js
// writes the same button and highlight as HTML; keep the two alike. Rolls and links
// inside it are off: a button can't hold another control. quiet: no underline at rest, for a
// name rather than a number.
export const Editable = ({ path, quiet, children }) => {
  const display = useDisplay()
  const label = display.onEdit && path ? display.editLabel?.(path) : null
  if (!label) return children
  return (
    <button type="button" className={`Monster__edit${quiet ? ' Monster__edit--quiet' : ''}`} data-edit={path} aria-label={label} aria-haspopup="dialog" aria-expanded={display.editing === path} onClick={() => display.onEdit(path)}>
      <DisplayProvider value={{ ...display, onRoll: null, onOpenLink: null, rules: null }}>{children}</DisplayProvider>
    </button>
  )
}

// The consumer's few words after a part (editNote), such as "check its numbers". Pressing them edits it.
export const EditNote = ({ path }) => {
  const { editNote, onEdit, editing } = useDisplay()
  const note = onEdit && path ? editNote?.(path) : null
  if (!note) return null
  return <>{' '}<button type="button" className="Monster__edit-note" aria-haspopup="dialog" aria-expanded={editing === path} onClick={() => onEdit(path)}>{note}</button></>
}

/**
 * Wraps children with a highlight element if the given path was modified by a template.
 * Use block={true} when wrapping div-level content (abilities, protections sections).
 * Use added={true} for whole-entry wrappers that must only highlight when the
 * entry itself was ADDED — a modified field inside an existing entry then
 * relies on its own inner Changed wrapper instead of lighting the whole block.
 * A value the consumer can edit also becomes a button, changed or not; blocks never do.
 * Use edit={false} when the values inside have edit buttons of their own.
 * The tooltip names the template(s) responsible — stacked templates each list.
 */
const Changed = ({ path, block, added, edit = true, quiet, children }) => {
  const changedAny = useIsChanged(path)
  const addedOnly = useIsAdded(path)
  const changed = added ? addedOnly : changedAny
  const sources = useChangeSources(path)
  const content = block || !edit ? children : <Editable path={path} quiet={quiet}>{children}</Editable>
  if (!changed) return content
  const Tag = block ? 'div' : 'span'
  const title = sources.length > 0
    ? `Modified by ${sources.join(', ')}`
    : 'Modified by template'
  return (
    <Tag className={`Monster__changed${block ? ' Monster__changed--block' : ''}`} title={title}>
      {content}
    </Tag>
  )
}

export default Changed
