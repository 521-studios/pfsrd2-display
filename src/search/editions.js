import React from 'react'
import PropTypes from 'prop-types'

// A search row for something printed in both editions carries the other one as
// `alternate`. The API leads with the remastered one.

export const EDITIONS = [['remastered', 'Remastered'], ['legacy', 'Legacy']]

// The same pair, led by its other half.
export function swap(row) {
  const { alternate, ...lead } = row
  return { ...alternate, alternate: lead }
}

// The row led by `edition` ('remastered' or 'legacy'), if it has that edition (nj4bp).
// An entry printed in one edition only comes back as it is.
export function leadWith(row, edition) {
  return row.alternate && row.edition !== edition && row.alternate.edition === edition ? swap(row) : row
}

const fits = (entry, { traits = [], levelMin, levelMax }) => {
  const has = new Set((entry.traits || []).map((t) => t.toLowerCase()))
  const lo = entry.level_min ?? entry.level
  const hi = entry.level_max ?? entry.level
  return traits.every((t) => has.has(t.toLowerCase())) &&
    (!levelMin || hi >= Number(levelMin)) && (!levelMax || lo <= Number(levelMax))
}

// As leadWith, but when a trait or level filter fits one half only, that half leads: under
// "Evil", the legacy creature, as no remastered one has the trait.
export function leadFor(row, edition, filters) {
  if (!edition || !row.alternate) return row
  const [first, other] = [fits(row, filters || {}), fits(row.alternate, filters || {})]
  return first === other ? leadWith(row, edition) : first ? row : swap(row)
}

// Two joined buttons. It says which edition leads, and hides nothing, so it isn't a filter.
export function EditionToggle({ edition, onChange }) {
  return (
    <div className="EditionToggle" role="group" aria-label="Edition">
      {EDITIONS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          className="EditionToggle__option"
          aria-pressed={edition === value}
          data-testid={`edition-${value}`}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

EditionToggle.propTypes = { edition: PropTypes.string, onChange: PropTypes.func.isRequired }
