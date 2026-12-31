import React, { useRef } from 'react'
import PropTypes from 'prop-types'
import { entryKey } from '../shared/entryKey'

// TemplatePicker is the presentational control for applying/stacking templates:
// a dropdown to add one, plus tags for the applied stack (remove any / clear all).
// Pure UI — the consumer owns the data: pass the `templates` list (from
// listTemplates) and the current `stack`, and wire onApply (which calls
// applyTemplate), onRemove (given the entry's index), and onClearAll. `error` is a line
// about the last change, read out when it appears. Interactive per-template
// SELECTIONS (SelectionsPanel) are intentionally out of scope here — elite/weak
// and no-selection templates first (see the v2 design's open decision 2).
export default function TemplatePicker({
  templates = [],
  stack = [],
  onApply,
  onRemove,
  onClearAll,
  loading = false,
  error,
  label = 'Templates:',
}) {
  // Remove/clear unmount the clicked button; hand focus back to the select.
  const selectRef = useRef(null)
  // Families go last, in a group of their own, so the templates stay where they were.
  const isFamily = (t) => t.type === 'monster_families'
  const families = templates.filter(isFamily)
  const refocus = (fn) => () => { fn(); selectRef.current?.focus() }
  return (
    <div className="TemplatePicker">
      <div className="TemplatePicker__row">
        <strong className="TemplatePicker__label">{label}</strong>
        <select
          ref={selectRef}
          className="TemplatePicker__select"
          aria-label={label}
          data-testid="template-select"
          aria-disabled={loading || undefined} // not disabled: that would drop the focus
          defaultValue=""
          onChange={(e) => {
            const t = templates.find((t) => entryKey(t) === e.target.value)
            if (t && !loading) onApply(t)
            e.target.value = '' // reset so the same template can be applied again (stacking)
          }}
        >
          <option value="" disabled>
            {loading ? 'Applying…' : '+ Add template'}
          </option>
          {templates.filter((t) => !isFamily(t)).map((t) => (
            <option key={entryKey(t)} value={entryKey(t)}>
              {t.name}
            </option>
          ))}
          {families.length > 0 && (
            <optgroup label="Families">
              {families.map((t) => (
                <option key={entryKey(t)} value={entryKey(t)}>
                  {t.source ? `${t.name} (${t.source})` : t.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      {error && <div role="alert" className="TemplatePicker__error">{error}</div>}
      {stack.length > 0 && (
        <div className="TemplatePicker__stack">
          {stack.map((entry, i) => (
            <span key={i} className="TemplatePicker__tag" data-testid="template-tag">
              {entry.template.name}
              <button
                type="button"
                className="TemplatePicker__remove"
                data-testid="template-remove"
                aria-label={`Remove ${entry.template.name}`}
                onClick={refocus(() => onRemove(i))}
              >
                ×
              </button>
            </span>
          ))}
          {stack.length > 1 && (
            <button type="button" className="TemplatePicker__clear" onClick={refocus(onClearAll)}>
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  )
}

TemplatePicker.propTypes = {
  templates: PropTypes.arrayOf(
    PropTypes.shape({
      entry_id: PropTypes.string,
      game_id: PropTypes.string,
      name: PropTypes.string,
      type: PropTypes.string,
      source: PropTypes.string,
    }),
  ),
  // stack entries carry at least { template: { name } } (the applied provenance).
  stack: PropTypes.arrayOf(
    PropTypes.shape({ template: PropTypes.shape({ name: PropTypes.string }) }),
  ),
  onApply: PropTypes.func.isRequired,
  onRemove: PropTypes.func,
  onClearAll: PropTypes.func,
  loading: PropTypes.bool,
  error: PropTypes.string,
  label: PropTypes.string,
}
