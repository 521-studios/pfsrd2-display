import React from 'react'
import Modifiers from './Modifiers'
import Markdown from '../../shared/Markdown'
import { EntryLink } from '../../shared/links'

const Protection = (props) => {
  const { protection, children } = props

  if (!protection) { return null }

  const renderValue = (protection) => {
    if (protection.value) {
      return ` ${protection.value}`
    }
    return ''
  }

  return (
    <span className='Monster__protection'>
      <EntryLink link={protection.link}><Markdown text={protection.name} /></EntryLink>{renderValue(protection)}<Modifiers modifiers={protection.modifiers} />{children}
    </span>
  )
}

export default Protection
