import React from 'react'
import SpellList from './SpellList'
import RollableText from '../../shared/RollableText'
import Changed, { EditNote, Editable } from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { mergeRepeats, noteWithCount } from '../../shared/repeats'
import { useDisplay } from '../../context/DisplayContext'
import { decoratedNumber } from '../../shared/utils'

const Spells = (props) => {
  const { spells, i, basePath } = props
  const { monsterName } = useDisplay()

  if (!spells) { return null }

  const getModifiers = () => {
    let items = []
    if (spells.saving_throw) {
      const dc = spells.saving_throw.dc
      items.push(
        <Changed path={basePath ? `${basePath}/saving_throw/dc` : null} key="dc">
          <span> DC {dc}</span>
        </Changed>
      )
    }
    if (spells.focus_points) {
      const fpPath = basePath ? `${basePath}/focus_points` : null
      // j3mu: the separator sits outside the highlight, as the notes' does.
      items.push(
        <React.Fragment key="fp">
          {items.length > 0 ? ', ' : ' '}
          <Changed path={fpPath}><span>{spells.focus_points} Focus Point{spells.focus_points === 1 ? '' : 's'}</span></Changed>
        </React.Fragment>
      )
    }
    if (spells.notes) {
      mergeRepeats(spells.notes).forEach(({ item: note, index: j, count }) => {
        // kmlf: the separator sits outside the highlight, whose padding read as a space before the comma.
        items.push(
          <React.Fragment key={`note-${j}`}>
            {items.length > 0 ? ', ' : ' '}
            <Changed path={basePath ? `${basePath}/notes/${j}` : null}>
              <span>{noteWithCount(note, count)}</span>
            </Changed>
          </React.Fragment>
        )
      })
    }
    let label = `${spells.name} Attack`
    let spell_attack = null
    if (spells.spell_attack > 0) {
      spell_attack = spells.spell_attack
    }
    if (items.length === 0 && !spell_attack) {
      return null
    }
    // jfo3: the ';' separates the DC and attack from the spells; with none yet, it's left off.
    const semicolon = spells.spell_list?.length ? ';' : null
    return (
      <span>
        {items}
        {items.length > 0 && spell_attack ? <span>{', '}</span> : null}
        {spell_attack ? <span>attack{' '}
          <span className="Monster__nobreak"><Changed path={basePath ? `${basePath}/spell_attack` : null}>
            <RollableText type="d20" label={`${monsterName} ${label}`} name={`${spells.name} attack`} formula={`1d20${decoratedNumber(spell_attack)}`}>
              {decoratedNumber(spell_attack)}
            </RollableText>
          </Changed>{semicolon}</span>
        </span> : semicolon}
      </span>
    )
  }

  let modifiers = getModifiers()

  return (
    <div className="Monster__spells" key={i}>
      <Editable path={`/stat_block/offense/offensive_actions/${i}`} quiet><strong className="Monster__ability-name">{spells.name}</strong></Editable>{' '}
      {modifiers}{' '}
      {(spells.spell_list || []).map((sl, j) => {
        return (<SpellList spell_list={sl} basePath={basePath ? `${basePath}/spell_list/${j}` : null} key={j} />)
      })}
      {basePath ? <AddToList list={`${basePath}/spell_list`} before={null} /> : null}
      <EditNote path={`/stat_block/offense/offensive_actions/${i}`} />
    </div>
  )
}

export default Spells
