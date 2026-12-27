import React from 'react'
import { useDisplay } from '../context/DisplayContext'

// The plus after a list's last item, for a consumer that can add to it. kind: what it adds,
// for a list that holds more than one kind of thing. inside: a bracket closes right after it.
export const AddToList = ({ list, kind, before = ' ', inside, children }) => {
  const { editLabel, onEdit, editing } = useDisplay()
  const path = `${list}/-${kind ? `/${kind}` : ''}` // "-" is JSON Pointer's name for the place after a list's last item
  const label = onEdit ? editLabel?.(path) : null
  if (!label) { return null }
  return (
    <>{before}<button type="button" className={`Monster__edit Monster__edit--quiet Monster__add${inside ? ' Monster__add--inside' : ''}`} data-edit={path} aria-label={label} aria-haspopup="dialog" aria-expanded={editing === path} onClick={() => onEdit(path)}>
      +{children ? ` ${children}` : null}
    </button></>
  )
}

// The bar at the end of a section: what could be added that has no list of its own to
// hold a plus. lists: [path, the word on the button, its items, kind][]; one with items is left
// out, and one with a kind has the path of its AddToList. abilities: the path of the section's abilities, which are always offered.
export const AddBar = ({ lists = [], abilities }) => {
  const { editLabel, onEdit } = useDisplay()
  const all = [...lists.filter(([, , items]) => !items?.length), [abilities, 'Ability']]
  if (!onEdit || !all.some(([list, , , kind]) => editLabel?.(`${list}/-${kind ? `/${kind}` : ''}`))) { return null }
  return (
    <div className="Monster__add-bar">
      {all.map(([list, word, , kind]) => <AddToList list={list} kind={kind} before={null} key={word}>{word}</AddToList>)}
    </div>
  )
}
