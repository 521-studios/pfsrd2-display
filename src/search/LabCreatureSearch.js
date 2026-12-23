import React, { useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import TypeAhead from './TypeAhead.js'
import { LevelRange } from './filters.js'

// LabCreatureSearch finds Monster Lab creatures (h1hn.20.5), apart from the
// published-rules CreatureSearch. The consumer owns the data, as with CreatureSearch:
// search(query, { scope, levelMin, levelMax }) calls the Lab's GET /search and
// resolves to its `creatures`. onSelect gets the creature as the Lab sent it; the
// consumer then fetches /creatures/{id}/ref.
//
// Tabs: My creatures, plus Community when `community` is set. Signed out, My
// creatures asks you to sign in instead of searching. Your list shows before you type.
export default function LabCreatureSearch({ search, onSelect, signedIn = true, community = false, levelFilter, current, ...props }) {
  const [scope, setScope] = useState('mine')
  const [levelMin, setLevelMin] = useState('')
  const [levelMax, setLevelMax] = useState('')
  const filters = useMemo(() => ({ scope, levelMin, levelMax }), [scope, levelMin, levelMax])

  // TypeAhead keys rows on game_id and prints `type` before the level.
  const rows = (q, f) =>
    Promise.resolve(search(q, f)).then((cs) =>
      (cs || []).map((c) => ({
        ...c,
        game_id: `lab:${c.id}`,
        type: [c.size || 'Creature', c.author_name ? `by ${c.author_name}` : null].filter(Boolean).join(' · '),
        lab: c,
      })),
    )

  const tabs = community ? (
    <div className="LabCreatureSearch__tabs" role="group" aria-label="Whose creatures">
      {[['mine', 'My creatures'], ['community', 'Community']].map(([s, label]) => (
        <button
          key={s}
          type="button"
          className="LabCreatureSearch__tab"
          aria-pressed={scope === s}
          data-testid={`lab-scope-${s}`}
          onClick={() => setScope(s)}
        >
          {label}
        </button>
      ))}
    </div>
  ) : null

  return (
    <div className="LabCreatureSearch">
      {tabs}
      {scope === 'mine' && !signedIn ? (
        <div className="CreatureSearch__status" role="status" data-testid="lab-sign-in">
          Sign in to see your Monster Lab creatures
        </div>
      ) : (
        <TypeAhead
          {...props}
          search={rows}
          onSelect={(r) => onSelect(r.lab)}
          current={current != null ? `lab:${current}` : undefined}
          filters={filters}
          minChars={0}
          filterBar={
            levelFilter ? (
              <div className="CreatureSearch__filters">
                <LevelRange min={levelMin} max={levelMax} onMin={setLevelMin} onMax={setLevelMax} block="CreatureSearch" />
              </div>
            ) : null
          }
          block="CreatureSearch"
          inputTestId="lab-search"
          resultTestId="lab-result"
          placeholder={props.placeholder ?? 'Search Monster Lab creatures…'}
        />
      )}
    </div>
  )
}

LabCreatureSearch.propTypes = {
  // search(query, { scope: 'mine'|'community', levelMin, levelMax }) -> Promise<creature[]>,
  // the Lab's /search `creatures` ({id, name, base, level, traits, size, updated, author_name?}).
  search: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired, // (creature) => void
  signedIn: PropTypes.bool, // default true; false shows the sign-in line on My creatures
  community: PropTypes.bool, // show the Community tab
  levelFilter: PropTypes.bool,
  current: PropTypes.string, // the Lab id of the creature open beside the list
  placeholder: PropTypes.string,
  debounceMs: PropTypes.number,
  ariaLabel: PropTypes.string,
  inputId: PropTypes.string,
  clearOnSelect: PropTypes.bool,
  autoFocus: PropTypes.bool,
}
