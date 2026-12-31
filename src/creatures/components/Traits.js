import React from 'react'
import Changed, { Editable } from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { useEntryLinks } from '../../context/EntryLinks'

// One badge. On a page of rules it's a button that finds the others (EntryLinks).
const Badge = ({ name, kind, finds }) => {
  const { onTrait } = useEntryLinks()
  const className = `Monster__trait Monster__trait--${kind}`
  return onTrait && finds?.length
    ? <button type="button" className={className} title="Show others with this trait" onClick={() => onTrait(finds)}>{name}</button>
    : <span className={className}>{name}</span>
}

const Traits = (props) => {
  const { traits, creatureTypes } = props

  if (!traits && !creatureTypes) { return null }

  let renderTraits = traitlist(traits)

  // creature_types are strings like "Animal", "Ghost", "Spirit", "Undead"
  // Render them as general trait badges after the regular traits
  // The original traits from the data also contain the base creature type,
  // so only add creature_types that aren't already in the traits list
  const traitNames = new Set(renderTraits.map(t => t.name))
  const extraTypes = (creatureTypes || [])
    .filter(ct => !traitNames.has(ct))
    .map(ct => ({ name: ct, class: 'general' }))

  return (
    <div className='Monster__traits'>
      {renderTraits.map((trait, i) => {
        const badge = <Badge name={trait.name} kind={trait.class} finds={trait.finds || [trait.trait.name]} />
        // A trait REPLACED in place by a template (Miniature's Small→Tiny) highlights,
        // keyed on its original creature_type.traits index. The merged alignment
        // abbreviation has no single source index, so it isn't highlighted (tee); its edit
        // path is the alignment's own.
        return trait.idx == null ? (
          <Editable key={i} path="/stat_block/creature_type/alignment" quiet>{badge}</Editable>
        ) : (
          <Changed key={i} path={`/stat_block/creature_type/traits/${trait.idx}`} quiet>
            {badge}
          </Changed>
        )
      })}
      {extraTypes.map((ct, i) => (
        <Changed key={`ct-${i}`} path="/stat_block/creature_type/creature_types">
          <Badge name={ct.name} kind={ct.class} finds={[ct.name]} />
        </Changed>
      ))}
      <AddToList list="/stat_block/creature_type/traits" />
    </div>
  )
}

const isRarity = trait => {
  const rarity = ["common", "uncommon", "rare", "unique"]
  // Spell and skill traits carry no classes; their rarity is the trait's name.
  const classes = trait.classes || [String(trait.name || '').toLowerCase()]
  for (let i = 0; i < rarity.length; i++) {
    if (classes.includes(rarity[i])) {
      return rarity[i]
    }
  }
  return null
}

const traitlist = traits => {
  let newTraits = []
  let sizeTraits = []
  let rarityTraits = []
  let alignmentTraits = []
  if (!traits) {
    return []
  }
  traits.forEach((trait, idx) => {
    // template-added badges may carry no classes at all — the parser's
    // remove_empty_fields strips empty arrays (Catfolk badge crashed the
    // stat block here); classless badges render as general traits
    const classes = trait.classes || []
    if (classes.includes('alignment')) {
      alignmentTraits.push(trait)
    } else if (classes.includes('size')) {
      sizeTraits.push({ 'name': trait.name, 'class': 'size', 'trait': trait, 'idx': idx })
    } else if (isRarity(trait)) {
      rarityTraits.push({ 'name': trait.name, 'class': isRarity(trait), 'trait': trait, 'idx': idx })
    } else {
      // a valued trait reads as the book prints it: Versatile P, Deadly d10 (sxgp)
      const name = trait.value ? `${trait.name} ${trait.value}` : trait.name
      newTraits.push({ 'name': name, 'class': 'general', 'trait': trait, 'idx': idx })
    }
  })

  let alignmentAbbrev = alignmentTraits.map(t => t.name.split(' ').map(n => n.charAt(0)).join('')).join('')
  alignmentAbbrev = alignmentAbbrev === "A" ? "Any" : alignmentAbbrev
  let renderTraits = []
  rarityTraits.forEach(t => { renderTraits.push(t) })
  if (alignmentAbbrev) {
    renderTraits.push({ 'name': alignmentAbbrev, 'class': 'alignment', 'finds': alignmentAbbrev === 'Any' ? [] : alignmentTraits.flatMap(t => t.name.split(' ')) })
  }
  sizeTraits.forEach(t => { renderTraits.push(t) })
  newTraits.forEach(t => { renderTraits.push(t) })
  return renderTraits
}

export default Traits
