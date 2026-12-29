import React, { useState, useCallback } from 'react'
import InlineAbility from './InlineAbility'
import RuleHost from '../../shared/RuleHost'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import UMAExpansion from '../../shared/UMAExpansion'
import { useDisplay } from '../../context/DisplayContext'
import { comma } from '../../shared/utils'
import Protections from './Protections'

const Hitpoints = (props) => {
  const { hp, hpIndex = 0 } = props
  const { editLabel, onEdit } = useDisplay()
  const [expandedUMAs, setExpandedUMAs] = useState({})

  const toggleUMA = useCallback((name) => {
    setExpandedUMAs(prev => ({ ...prev, [name]: !prev[name] }))
  }, [])

  if (!hp) { return null }

  const renderThresholds = (hp) => {
    if (hp.thresholds) {
      return (
        <span>
          {'; '}<strong className="Monster__heading">Thresholds</strong>{' '}
          {hp.thresholds.map((t, i) => {
            // Older troops shrink by squares, newer ones by segments.
            const size = t.squares ? ` (${t.squares} squares)` : t.segments ? ` (${t.segments} segments)` : ''
            return `${t.value}${size}${comma(i, hp.thresholds)}`
          })}
        </span>
      )
    }
  }

  const renderHardness = (hp) => {
    if (hp.hardness) {
      return (
        <span>
          {'; '}<strong className="Monster__heading">Hardness</strong>{' '}
          {hp.hardness}
        </span>
      )
    }
  }

  let abilities = hp.automatic_abilities

  const expandedAbilities = abilities
    ? abilities.filter(a => expandedUMAs[a.name] && a.universal_monster_ability)
    : []

  return (
    <div className='Monster__hitpoints'>
      <RuleHost>
      <div>
        <strong className="Monster__heading">HP</strong>
        {' '}
        <Changed path={`/stat_block/defense/hitpoints/${hpIndex}/hp`}>{hp.hp}</Changed>
        {hp.name ? ` (${hp.name}` : null}
        {abilities?.length ? <span>
          {', '}
          {abilities.map((a, i) => {
            const path = `/stat_block/defense/hitpoints/${hpIndex}/automatic_abilities/${i}`
            // An editable entry is a button, which can't hold the name's own; its comma stays outside, on its line.
            const editable = !!onEdit && !!editLabel?.(path)
            return (
              <React.Fragment key={i}>
                <span className={editable ? 'Monster__nobreak' : undefined}>
                  <Changed path={path} quiet={a.value === undefined}>
                    <InlineAbility ability={a} onToggleUMA={editable ? null : toggleUMA} umaExpanded={!!expandedUMAs[a.name]} />
                  </Changed>
                  {comma(i, abilities, ',')}
                </span>
                {comma(i, abilities, ' ')}
              </React.Fragment>
            )
          })}
        </span> : null}
        <AddToList list={`/stat_block/defense/hitpoints/${hpIndex}/automatic_abilities`} inside={!!hp.name} />
        {hp.name ? ')' : null}
        {renderThresholds(hp)}
        {renderHardness(hp)}
        <Protections protections={hp.immunities} protectionType='Immunities'
          changePath={`/stat_block/defense/hitpoints/${hpIndex}/immunities`} />
        <Protections protections={hp.resistances} protectionType='Resistances'
          changePath={`/stat_block/defense/hitpoints/${hpIndex}/resistances`} />
        <Protections protections={hp.weaknesses} protectionType='Weaknesses'
          changePath={`/stat_block/defense/hitpoints/${hpIndex}/weaknesses`} />
      </div>
      {expandedAbilities.map(a => (
        <UMAExpansion uma={a.universal_monster_ability} key={a.name} />
      ))}
      </RuleHost>
    </div>
  )
}

export default Hitpoints
