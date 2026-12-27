import React from 'react'
import Action from './Action'
import RollableText from '../../shared/RollableText'
import Changed, { EditNote, Editable } from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import Markdown from '../../shared/Markdown'
import { mergeRepeats, sumSigned, times } from '../../shared/repeats'
import { useDisplay } from '../../context/DisplayContext'
import { decoratedNumber, inlineTraits } from '../../shared/utils'

// Each trait can be tapped, and the plus goes where a new one would: inside the brackets. The
// commas and brackets sit outside the highlights, whose padding reads as a space (kmlf).
const Traits = ({ traits, path, canAdd }) => {
  const add = canAdd ? <AddToList list={path} inside={traits?.length > 0} /> : null
  if (!traits?.length) return add
  return <> ({traits.map((t, n) => <React.Fragment key={n}>{n ? ', ' : null}<Changed path={`${path}/${n}`} quiet>{inlineTraits([t])}</Changed></React.Fragment>)}{add}),</>
}

// The roll label for one damage entry: "{weapon}: ({types}) {notes}". Pure — it
// returns the string rather than writing `d.label` onto the (shared, prop) damage
// object, which mutated props during render (efi). Exported for unit testing.
export const damageLabel = (attack, d) => {
  const types = []
  if (d.persistent) types.push("persistent")
  if (d.damage_type) types.push(d.damage_type)
  if (d.splash) types.push("splash")
  const parts = [`${attack.weapon}:`]
  if (types.length > 0) parts.push(`(${types.join(" ")})`)
  if (d.notes) parts.push(d.notes)
  return parts.join(" ")
}

const Attack = (props) => {
  const { attack, i } = props
  const { monsterName, editLabel, onEdit } = useDisplay()

  if (!attack) { return null }

  const attackPath = `/stat_block/offense/offensive_actions/${i}/attack`
  const written = Boolean(attack.bonus) // one that is only text has no lists to add to

  const getDamageStructuredFormula = () => {
    let formulas = []
    let structured_formula = { name: `${monsterName} ${attack.weapon} damage`, formulas: formulas }
    for (var j = 0; j < attack.damage.length; j++) {
      let damage = attack.damage[j]
      let formula = {}
      if (damage.effect) {
        formula.label = damage.effect
      } else {
        let label_parts = []
        if (damage.persistent) {
          label_parts.push("persistent")
          formula.note = damage.formula
        } else {
          formula.formula = damage.formula
        }
        label_parts.push(damage.damage_type)
        if (damage.splash) {
          label_parts.push("splash")
          formula.note = damage.formula
        }
        if (damage.notes) {
          // ja35: a persistent part has no formula to roll, so its dice are only in the note.
          formula.note = damage.persistent && damage.formula ? `${damage.formula}, ${damage.notes}` : damage.notes
        }
        formula.label = label_parts.join(" ")
      }
      formulas.push(formula)
    }
    return structured_formula
  }

  const getDamage = () => {
    if (attack.damage && attack.damage.length > 0) {
      const sf = getDamageStructuredFormula()
      const label = `${monsterName} ${attack.weapon} Damage`
      return (
        <React.Fragment>
          <strong className="Monster__ability-label"> <RollableText type="complex" label={label} name={attack.weapon} structuredFormula={sf}>Damage</RollableText></strong>&nbsp;
          {mergeRepeats(attack.damage).map(({ item, index: j, count }, k) => {
            const formula = sumSigned(item.formula, count)
            // Design (#91): a summed bonus carries its count with the template name, "+4 (Elite ×2)".
            const summed = count > 1 && formula !== item.formula
            const d = { ...item, formula, notes: summed ? `(${[item.notes, `×${count}`].filter(Boolean).join(' ')})` : item.notes }
            const dmgBasePath = `${attackPath}/damage/${j}`
            // kmlf: the comma sits outside the highlight, whose padding read as a space before it.
            return (
              <React.Fragment key={j}>
              {k === 0 ? null : ', '}
              <Changed path={dmgBasePath}>
                {/* pb8j: a bare adjustment ("+2 Elite") is short; it wraps as one piece, so its highlight never splits. */}
                <span className={/^[+−–-]\d+$/.test(d.formula || '') && !d.damage_type ? 'Monster__adjustment' : undefined}>
                  {d.formula ? <RollableText type="formula" label={damageLabel(attack, d)} name={[attack.weapon, d.damage_type, 'damage'].filter(Boolean).join(' ')} formula={d.formula}>{d.formula}</RollableText> : null}
                  {d.effect ? <React.Fragment>{' '}{d.effect}</React.Fragment> : null}
                  {d.persistent ? <React.Fragment>{' '}persistent</React.Fragment> : null}
                  {d.splash ? <React.Fragment>{' '}splash</React.Fragment> : null}
                  {d.damage_type ? <React.Fragment>{' '}{d.damage_type}</React.Fragment> : null}
                  {d.notes ? <React.Fragment>{' '}{d.notes}</React.Fragment> : null}
                  {summed ? null : times(count)}
                </span>
              </Changed>
              </React.Fragment>
            )
          })}
          {written ? <AddToList list={`${attackPath}/damage`} /> : null}
        </React.Fragment>
      )
    }
    // With its last part gone, it can still be given another.
    if (written && onEdit && editLabel?.(`${attackPath}/damage/-`)) {
      return <> <strong className="Monster__ability-label">Damage</strong><AddToList list={`${attackPath}/damage`} /></>
    }
    return ""
  }

  const bonusBasePath = `${attackPath}/bonus/bonuses`

  const getBonuses = () => {
    if (attack.bonus) {
      return (
        <Changed path={bonusBasePath}>
          <RollableText type="d20" label={`${attack.name} ${attack.weapon} (1st attack)`} name={`${attack.weapon} attack`} formula={`1d20${decoratedNumber(attack.bonus.bonuses[0])}`}>
            {decoratedNumber(attack.bonus.bonuses[0])}
          </RollableText>
          {' '}
          <span className="Monster__nobreak">[<RollableText type="d20" label={`${attack.name} ${attack.weapon} (2nd attack)`} name={`${attack.weapon} second attack`} formula={`1d20${decoratedNumber(attack.bonus.bonuses[1])}`}>
            {decoratedNumber(attack.bonus.bonuses[1])}
          </RollableText>/<RollableText type="d20" label={`${attack.name} ${attack.weapon} (3rd attack)`} name={`${attack.weapon} third attack`} formula={`1d20${decoratedNumber(attack.bonus.bonuses[2])}`}>
            {decoratedNumber(attack.bonus.bonuses[2])}
          </RollableText>]</span>
        </Changed>
      )
    }
    return ""
  }

  const requirements = () => {
    if (!attack.requirement) {
      return null
    }
    return (
      <React.Fragment>
        <strong className="Monster__ability-label">Requirements</strong>&nbsp;
        {attack.requirement};&nbsp;
        <strong className="Monster__ability-label">Effect</strong>&nbsp;
      </React.Fragment>
    )
  }

  let damage = getDamage()
  let bonuses = getBonuses()
  const action = attack.action_type || attack.action

  return (
    <div key={i}>
      <Editable path={`/stat_block/offense/offensive_actions/${i}`} quiet><strong className="Monster__ability-name">{attack.name}</strong></Editable>{' '}
      {action ? <Action name={action.name} /> : null}
      {requirements()}
      {attack.weapon} {bonuses}
      <Traits traits={attack.traits} path={`${attackPath}/traits`} canAdd={written} />
      {damage}
      {!attack.bonus && attack.text ? <Markdown text={` ${attack.text}`} /> : null}
      <EditNote path={`/stat_block/offense/offensive_actions/${i}`} />
    </div>
  )
}

export default Attack
