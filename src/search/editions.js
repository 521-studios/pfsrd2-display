import React from 'react'
import PropTypes from 'prop-types'

// A search result for something printed in both editions carries the other half: `alternate`
// from the suggest route, or `alternates`, a list, from /search?pairs=true (a few entries have
// several). The API leads with the remastered one.

export const EDITIONS = [['remastered', 'Remastered'], ['legacy', 'Legacy']]

export const partners = (row) => row.alternates ?? (row.alternate ? [row.alternate] : [])

// The same result with `half`, one of its partners, on top and the rest under it.
export function promote(row, half) {
  const { alternate, alternates, ...lead } = row
  return alternates ? { ...half, alternates: [lead, ...alternates.filter((h) => h !== half)] } : { ...half, alternate: lead }
}

function choose(row, edition, fits) {
  const halves = [row, ...partners(row)]
  const fitting = halves.filter(fits)
  const pool = fitting.length ? fitting : halves
  const half = pool.find((h) => h.edition === edition) ?? pool[0]
  return half === row ? row : promote(row, half)
}

// The result led by its first half of `edition` ('remastered' or 'legacy'), if it has one
// (nj4bp). A half the API marked `fits: false` doesn't lead while another fits.
export const leadWith = (row, edition) => choose(row, edition, (h) => h.fits !== false)

// As leadWith, for the suggest route, which doesn't mark halves: works out from the trait and
// level filters which half fits. Under "Evil" that's the legacy creature.
export function leadFor(row, edition, filters) {
  if (!edition) return row
  return row.alternate ? choose(row, edition, (h) => meets(h, filters || {})) : leadWith(row, edition)
}

const meets = (entry, { traits = [], levelMin, levelMax }) => {
  const has = new Set((entry.traits || []).map((t) => t.toLowerCase()))
  const lo = entry.level_min ?? entry.level
  const hi = entry.level_max ?? entry.level
  return traits.every((t) => has.has(t.toLowerCase())) &&
    (!levelMin || hi >= Number(levelMin)) && (!levelMax || lo <= Number(levelMax))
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
