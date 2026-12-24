import React from 'react'
import Language from './Language'
import Modifiers from './Modifiers'
import InlineAbility from './InlineAbility'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { comma } from '../../shared/utils'

// Everything the line prints: languages, telepathy and the like, and notes.
export const languageParts = (languages) =>
  [languages?.languages, languages?.communication_abilities, languages?.modifiers].flatMap((x) => x || [])

const Languages = (props) => {
  const { languages } = props

  if (!languageParts(languages).length) { return null }

  const langs = languages.languages || []
  const abilities = languages.communication_abilities || []

  return (
    <div className='Monster__languages'>
      <strong className="Monster__heading">Languages </strong>
      {langs.map((l, i) =>
        <React.Fragment key={i}>
          <Changed path={`/stat_block/statistics/languages/languages/${i}`}><Language language={l} /></Changed>
          {comma(i, langs)}
        </React.Fragment>
      )}
      {langs.length ? comma(-1, abilities, "; ") : null}
      {abilities.map((c, i) =>
        <React.Fragment key={i}>
          <Changed path={`/stat_block/statistics/languages/communication_abilities/${i}`}><InlineAbility ability={c} /></Changed>
          {comma(i, abilities)}
        </React.Fragment>
      )}
      <Modifiers modifiers={languages.modifiers} semicolon={true} />
      <AddToList list="/stat_block/statistics/languages/languages" />
    </div>
  )
}

export default Languages
