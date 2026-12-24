import React from 'react'
import { useDisplay } from '../context/DisplayContext'

// The plus after a list's last item, for a consumer that can add to it.
export const AddToList = ({ list, before = ' ', children }) => {
  const { editLabel, onEdit, editing } = useDisplay()
  const path = `${list}/-` // JSON Pointer's name for the place after a list's last item
  const label = onEdit ? editLabel?.(path) : null
  if (!label) { return null }
  return (
    <>{before}<button type="button" className="Monster__edit Monster__edit--quiet Monster__add" data-edit={path} aria-label={label} aria-haspopup="dialog" aria-expanded={editing === path} onClick={() => onEdit(path)}>
      +{children ? ` ${children}` : null}
    </button></>
  )
}

// The bar at the end of a section: what could be added that has no list of its own to
// hold a plus. lists: [path, the word on the button, its items][]; one with items is left
// out. abilities: the path of the section's abilities, which are always offered.
export const AddBar = ({ lists = [], abilities }) => {
  const { editLabel, onEdit } = useDisplay()
  const all = [...lists.filter(([, , items]) => !items?.length), [abilities, 'Ability']]
  if (!onEdit || !all.some(([list]) => editLabel?.(`${list}/-`))) { return null }
  return (
    <div className="Monster__add-bar">
      {all.map(([list, word]) => <AddToList list={list} before={null} key={list}>{word}</AddToList>)}
    </div>
  )
}
