import React, { useMemo, useRef, useState } from 'react'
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
export default function LabCreatureSearch({ search, onSelect, signedIn = true, community = false, onSignIn, levelFilter, current, ...props }) {
  // Signed out, My creatures can't show anything, so start on Community when it's there.
  // Until a tab is clicked this follows signedIn, which may settle after the first render.
  const [chosen, setScope] = useState(null)
  const scope = chosen ?? (!signedIn && community ? 'community' : 'mine')
  // A tab click drops the other tab's rows at once and searches what's typed there.
  // Focus stays on the tab: only the first mount may autofocus (signed out, the
  // list mounts when you leave My creatures).
  const tabbed = useRef(false)
  const [levelMin, setLevelMin] = useState('')
  const [levelMax, setLevelMax] = useState('')
  const filters = useMemo(() => ({ scope, levelMin, levelMax }), [scope, levelMin, levelMax])

  // TypeAhead keys rows on entryKey and prints `type` before the level.
  const rows = (q, f) =>
    Promise.resolve(search(q, f)).then((cs) =>
      cs.map((c) => ({ // no list: this throws, and TypeAhead says the search didn't load
        ...c,
        entry_id: undefined, // the row is the Lab's creature, whatever ids it carries
        game_id: `lab:${c.id}`,
        type: [c.size || 'Creature', c.author_name ? `by ${c.author_name}` : null].filter(Boolean).join(' · '),
        alternate: undefined, // TypeAhead's other-edition button: not a Lab thing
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
          onClick={() => {
            tabbed.current = true
            setScope(s)
          }}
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
          {onSignIn ? (
            <button type="button" className="LabCreatureSearch__sign-in" onClick={onSignIn}>Sign in</button>
          ) : 'Sign in'}{' '}
          to see your Monster Lab creatures
        </div>
      ) : (
        <TypeAhead
          {...props}
          resetKey={scope}
          autoFocus={tabbed.current ? false : props.autoFocus}
          search={rows}
          onSelect={(r) => onSelect(r.lab)}
          current={current != null ? `lab:${current}` : undefined}
          filters={filters}
          minChars={0}
          emptyText={levelMin || levelMax ? undefined : scope === 'mine' ? 'No Monster Lab creatures yet' : 'No community creatures yet'}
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
  onSignIn: PropTypes.func, // signed out: "Sign in" becomes a button that calls it
  levelFilter: PropTypes.bool,
  current: PropTypes.string, // the Lab id of the creature open beside the list
  placeholder: PropTypes.string,
  debounceMs: PropTypes.number,
  ariaLabel: PropTypes.string,
  inputId: PropTypes.string,
  clearOnSelect: PropTypes.bool,
  autoFocus: PropTypes.bool,
}
