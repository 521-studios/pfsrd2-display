import React from 'react'
import SpellList from './SpellList'
import Modifiers from './Modifiers'
import RollableText from '../../shared/RollableText'
import Changed, { EditNote, Editable } from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { mergeRepeats, noteWithCount } from '../../shared/repeats'
import { useDisplay } from '../../context/DisplayContext'
import { decoratedNumber } from '../../shared/utils'

// `owner` names whose spells these are in a roll, when that isn't the card's creature.
const Spells = (props) => {
  const { spells, i, basePath, owner } = props
  const { monsterName } = useDisplay()

  if (!spells) { return null }

  const noteText = ({ item: note, index: j, count }) => (
    <Changed path={basePath ? `${basePath}/notes/${j}` : null}>
      <span>{noteWithCount(note, count)}</span>
    </Changed>
  )

  const getModifiers = () => {
    let items = []
    const notes = mergeRepeats(spells.notes || [])
    // The books print "DC 32, attack +24; As young barrage dragon, plus 6th disintegrate", and the data drops the "plus".
    const isBase = ({ item }) => /^as\b/i.test(item)
    const bases = notes.filter(isBase)
    if (spells.saving_throw) {
      const dc = spells.saving_throw.dc ?? spells.saving_throw.dc_text
      items.push(
        <Changed path={basePath ? `${basePath}/saving_throw/dc` : null} key="dc">
          <span> DC {dc}</span>
        </Changed>,
        <Modifiers modifiers={spells.saving_throw.modifiers} key="dc-modifiers" />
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
    notes.filter((n) => !isBase(n)).forEach((n) => {
      // kmlf: the separator sits outside the highlight, whose padding read as a space before the comma.
      items.push(<React.Fragment key={`note-${n.index}`}>{items.length > 0 ? ', ' : ' '}{noteText(n)}</React.Fragment>)
    })
    let label = `${spells.name} Attack`
    let spell_attack = null
    if (spells.spell_attack > 0) {
      spell_attack = spells.spell_attack
    }
    // A visitant's attack "varies" with its creature.
    const attackText = !spell_attack && spells.spell_attack_text
    if (attackText) {
      items.push(<React.Fragment key="attack">{items.length > 0 ? ', ' : ' '}attack {attackText}</React.Fragment>)
    }
    if (items.length === 0 && !spell_attack && !bases.length) {
      return null
    }
    // jfo3: the ';' separates the DC and attack from the spells; with none yet, it's left off.
    const hasList = spells.spell_list?.length > 0
    const semicolon = hasList && !bases.length ? ';' : null
    return (
      <span>
        {items}
        {items.length > 0 && spell_attack ? <span>{', '}</span> : null}
        {spell_attack ? <span className="Monster__nobreak">attack{' '}
          <Changed path={basePath ? `${basePath}/spell_attack` : null}>
            <RollableText type="d20" label={`${owner || monsterName} ${label}`} name={`${spells.name} attack`} formula={`1d20${decoratedNumber(spell_attack)}`}>
              {decoratedNumber(spell_attack)}
            </RollableText>
          </Changed>{semicolon}
        </span> : semicolon}
        {bases.map((n) => (
          <React.Fragment key={`note-${n.index}`}>{items.length > 0 || spell_attack ? '; ' : ' '}{noteText(n)}{hasList ? ', plus' : null}</React.Fragment>
        ))}
      </span>
    )
  }

  let modifiers = getModifiers()
  const entryPath = basePath ? `/stat_block/offense/offensive_actions/${i}` : null

  return (
    <div className="Monster__spells" key={i}>
      <Editable path={entryPath} quiet><strong className="Monster__ability-name">{spells.name}</strong></Editable>{' '}
      {modifiers}{' '}
      {(spells.spell_list || []).map((sl, j) => {
        return (<SpellList spell_list={sl} basePath={basePath ? `${basePath}/spell_list/${j}` : null} key={j} />)
      })}
      {basePath ? <AddToList list={`${basePath}/spell_list`} before={null} /> : null}
      <EditNote path={entryPath} />
    </div>
  )
}

// A section's or sidebar's `spells` blocks. Data published before the lists left `text`
// carries both, so a block whose bold name is still in the text isn't drawn twice.
export const SectionSpells = ({ section }) =>
  (section.spells || [])
    .filter((b) => !(section.text || '').includes(`**${b.name}`))
    .map((b, i) => <Spells spells={b} owner={section.name} key={i} />)

export default Spells
