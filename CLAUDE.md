# pfsrd2-display

Reusable React library for rendering Pathfinder 2e creature stat blocks from pfsrd2-data JSON. `dev/` is also the public
Rules Reference site.

**New here? Read `docs/LANE.md` first**: what this repo owns, traps, checks before a merge and a release, what is waiting.

## Architecture

```
pfsrd2-display/
├── src/                  # Library source
│   ├── index.js          # Public exports
│   ├── context/          # DisplayContext (onRoll, onLoadMonster, changedPaths)
│   ├── shared/           # RollableText, Changed, Markdown, utils, patches
│   ├── creatures/        # CreatureStatBlock router + V1_2/V1_3 renderers
│   │   └── components/   # Presentational components (AC, Attack, Ability, etc.)
│   └── constants/        # PropTypes shapes
├── dev/                  # Development harness (Vite + React)
│   ├── harness.jsx       # The open entry: stat blocks, templates, item and rules cards, sign-in
│   ├── RulesSearch.jsx   # The search page: one box over every type, filters, results, history
│   ├── rulesSearch.js    # Its rules, no React: type buttons (GROUPS), requests, address. New API types go here
│   ├── vite.config.mjs   # Dev server config with JSX-in-JS plugin
│   └── index.html        # Entry point
├── styles/               # CSS (extracted into dist/style.css on build)
├── assets/fonts/         # Pathfinder2eActions.ttf
└── docker-compose.yml    # Harness + pfsrd2-data-api
```

## Dev Harness

The `dev/` directory is a **reference implementation** for consumers of this library. It demonstrates the correct way to:

- Search for creatures via the pfsrd2-data-api
- Render stat blocks with `CreatureStatBlock`
- Wire up `onRoll`, `onLoadMonster`, and `imageBaseUrl` callbacks
- Apply templates via `POST /templates/apply` with multipart response parsing
- Stack multiple templates and merge patch documents
- Pass `patches` prop for change highlighting
- Filter templates by creature edition (server-side `applicable_to` — includes cross-type equivalence pairs)
- Paginate API responses
- Switch between schema versions

**Treat harness code as production-quality example code.** No shortcuts, no magic numbers, no fragile hacks. Consumers will copy patterns from here.

## Running

```bash
# Development (docker-compose: harness + API)
cp .env.example .env   # set REAL_HOME for snap docker
docker compose up
# → http://localhost:5173

# Build library
npm run build
# → dist/index.esm.js, dist/index.cjs, dist/style.css

# Tests
npm test
```

## Consumer API

```jsx
import { CreatureStatBlock } from '@521studios/pfsrd2-display'
import '@521studios/pfsrd2-display/style.css'

<CreatureStatBlock
  data={creatureJSON}
  patches={patchGroups}           // optional — from template API, enables highlighting
  onRoll={({ type, label, formula, structuredFormula }) => { /* ... */ }}
  onLoadMonster={(gameId) => { /* ... */ }}
  get={getRules}                     // optional: conditions, spells and skills open in place
  onOpenLink={({ 'game-obj': obj, aonid, name }) => { /* optional, being replaced by get */ }}
  editLabel={(path) => null}         // optional, with onEdit: see "Editing values"
  onEdit={(path) => { /* ... */ }}
  editSpan={(path) => null}          // optional: where an ability's text states the value
  editNote={(path) => null}          // optional: a few words after a part, such as "check its numbers"
  sectionEnd={(section) => null}     // optional: a node to end an open section or sidebar with; each has data-section="<name>"
  openSections                       // optional, for paper: its own sections and sidebars start open; family and template text stay folded
  editing={path}                     // the path whose dialog is open
  imageBaseUrl="/api/pfsrd2/images"  // currently unused — portraits removed pending CUP licensing
/>
```

## The edition toggle (nj4bp)

`edition` ('remastered' or 'legacy') with `onEditionChange(edition)` on `CreatureSearch` /
`ItemSearch` draws the Remastered / Legacy toggle and picks which half of a paired row
leads. It hides nothing and never searches again. A level or trait filter that fits one
half only makes that half lead. Without the two props, no toggle, and rows stay as the API
sent them. The host keeps the setting; `besideEdition` puts a node on the toggle's row.
`onSelect` gets the picked half, with the other as its `alternate`.
`leadWith(row, edition)` is the same swap for a host that draws its own rows.

## The search state (rkqgy)

`useRulesSearch` is what every rules search runs on: the wait after typing, dropping late
answers, filters, the next page and the leading edition. `TypeAhead` (so `CreatureSearch`
and `ItemSearch`) uses it; a page that shows cards uses it directly. `search(query, filters)`
may return an array. With `limit` it gets `{ limit, offset, counts }` as well and may return
`{ results, total, counts }`; `loadMore()` adds the next page. Key a row by `found[i]`, not
by the half on top: one legacy entry can lead two results. Pairs come as `alternate`
(suggest) or `alternates` (`/search?pairs=true`). Contract: 521-architect rules-search.md.

## Rules cards

`ConditionCard`, `SpellCard` and `SkillCard` render a condition, spell or skill
(game-obj `Conditions` / `Spells` / `Skills`, schema 1.0 only: fetch
`/entries/<id>/full` with no version) in book order. Each takes `data` (the
entry); a consumer picks the card by `data['game-obj']`. A remastered spell
shows its actions by the name and a "Defense" line; a legacy one, a Cast line
and "Saving Throw". See `dev/harness.jsx` for the wiring.
`SpellCard` draws rituals too (`Rituals`). `EntryCard` is the plain card for the rest:
feats, actions, traits, deities, backgrounds and so on; `ENTRY_KINDS` lists its game-objs.
A new kind goes in `src/entries/entryKinds.js`. Classes:
`.Monster__entry-line` (a labelled line), `.Monster__entry-action` and
`-action-name` (a skill action).

## Opening conditions, spells and skills

`get(path) => Promise<json>` is opt-in, on `CreatureStatBlock`, `HazardStatBlock` and
`AfflictionStatBlock`. It is the same function `listTemplates` takes: a path relative to
pfsrd2-data-api (`/entries/<id>/full`), rejecting or resolving to null when there's no
answer. Without it (a print sheet) names are plain text. With it, skills, listed spells,
condition immunities, Recall Knowledge skills, and the first mention of each
Conditions/Spells/Skills link in rules text become `<button class="Monster__link">`s
that open the rule's card under their line and close it again.

- ``const getRules = (path) => fetchJson(`/api/pfsrd2${path}`)``, defined outside the component.
- The library looks links up (`/entries/by-aonid/{game-obj}/{aonid}`), picks the creature's
  edition of a reprint or asks, and shows loading and errors. Pass a stable function:
  answers are kept per function, so reopening is instant.
- `RuleHost` (`src/shared`) wraps one printed line and draws the open cards after it. A new
  component that prints an `EntryLink`, or `Markdown` with `links`, needs one around it.
- In rules text a card goes under its line, list item or table, inserted into the HTML
  `Markdown` set. A line ends at a `<br>` or with its paragraph.
- Classes: `.Monster__rule` (the box, also `.Monster__uma-expansion`), `.Monster__rule-button`
  (Try again, and a choice of printing).

`onOpenLink(link)` is the older way, used when there is no `get`: the app opens the rule
itself. It goes once Let's Roll passes `get` (bd_521Studios-hvag7.1).

## Editing values

`editLabel(path)` and `onEdit(path)` are opt-in, for an app that edits the
creature (Monster Lab). Every value inside a `Changed` has a JSON Pointer with list
positions, such as `/stat_block/statistics/skills/0/value`. When `editLabel` returns
a string for it, the value becomes a `<button class="Monster__edit">` with that
string as its accessible name ("Stealth +7, change"), and a click calls `onEdit`.
Return null for a path that can't be edited. Pass `editing={path}` while its dialog is
open: that button has `aria-expanded="true"`, so the dialog can find it. Don't keep the
element, since a value that becomes changed gets a new one. If the old one had focus, the
new one takes it.

- The path is the wrapper's, not always the number's: a Strike's attack bonuses are one
  value (`…/attack/bonus/bonuses`), and a resistance is the whole item
  (`…/resistances/0`).
- Rolls and links inside an edit button are off, since a button can't hold another control.
- Whole blocks (`block`: abilities, sections) are never buttons, but an ability's name is:
  its path is the ability's (`…/interaction_abilities/0`, `…/offensive_actions/2/ability`),
  or the action's for a Strike, spells or an affliction (`…/offensive_actions/0`). It
  replaces the toggle that opens a universal ability's rules, so show those in the dialog.
  The alignment badge, which merges one or two traits, has `…/creature_type/alignment`.
- `/stat_block/offense/offensive_actions/-/attack` puts "+ Strike" in the offense bar,
  and `…/-/spells` puts "+ Spells" there.
- A path that ends in `/-` is a list's end: `editLabel` returning "Add a trait" for
  `/stat_block/creature_type/traits/-` puts a plus there. Traits, senses, languages, items, Speeds,
  immunities, resistances and weaknesses have one; a list that is empty is offered in a bar at the end
  of its section, with "+ Ability".
- A Strike has an edit point for each of its traits (`.../attack/traits/0`) and damage parts
  (`.../attack/damage/0`), and a list's end for both: inside the brackets, and after the last part.
  Both ends stay when the list is empty; a Strike that is only text has neither.
- Items (`/stat_block/gear/0`), senses (`/stat_block/senses/special_senses/0`), languages
  (`/stat_block/statistics/languages/languages/0`) and telepathy and the like
  (`…/languages/communication_abilities/0`) are buttons one at a time: return null for those
  your app can't change. An editable sense's name, like an ability's, replaces its rules toggle.
- Spells are buttons one at a time (`…/offensive_actions/1/spells/spell_list/0/spells/2`), in place of
  the link that opens the rule, so link to the rules in the dialog. Each entry ends in one plus, for all
  its ranks: `…/offensive_actions/1/spells/spell_list/-`.
- `editNote(path)` (optional) puts a few muted words after an ability, a Strike, a spells entry, an
  immunity, a resistance or a weakness, such as "check its numbers". They are a button too, which calls
  `onEdit` with the same path. Without `onEdit` they never show.
- Merged repeats ("+4 (Elite ×2)") have the path of the run's last entry only.

An ability's save DC (`.../saving_throw/<n>`) and damage (`.../damage/<n>`) are usually
stated only in its text, with no Save or Damage line. `editSpan(path)` returns where, as
`{ field: 'text' | 'effect', start, end }` (offsets into that field, end exclusive), and
those characters become the button. If it returns null for a value `editLabel` accepts,
the line is printed and holds the button. A path never gets two buttons.

## Search & Filtering

`CreatureSearch` / `ItemSearch` are debounced type-aheads. The **consumer owns the
data** (`search`, and the optional filter callbacks — auth/URL/types live in the
app); the library owns the UX. See `dev/harness.jsx` for the reference wiring
against pfsrd2-data-api.

```jsx
import { CreatureSearch, ItemSearch } from '@521studios/pfsrd2-display'

// search(query, filters) -> Promise<result[]>. filters is forwarded so the
// consumer builds the API params. Filter controls are opt-in: omit a callback
// and that control isn't rendered.
<CreatureSearch
  search={(q, { traits }) => fetchSuggest(q, { traits })}
  onSelect={(r) => {/* ... */}}
  suggestTraits={(prefix, selected) => fetchTraits(prefix, selected)} // → trait chips
/>

<ItemSearch
  search={(q, { traits, category, subcategory }) => fetchSuggest(q, { traits, category, subcategory })}
  onSelect={(it) => {/* ... */}}
  suggestTraits={(prefix, selected, facet) => fetchTraits(prefix, selected, facet)}  // → trait chips
  loadFacets={() => fetchFacets()}  // Promise<{category: string[]}> → category/subcategory selects
  levelFilter  // shows min/max level inputs; filters carry levelMin/levelMax
/>
```

- `suggestTraits(prefix, selected)` backs a co-occurrence chip typeahead — return
  only traits that still narrow the current selection (`/search/traits`). For
  `ItemSearch` it receives a 3rd `{ category, subcategory }` arg (the active facet)
  so suggestions co-occur within it too; `CreatureSearch` calls it with two args.
- `loadFacets()` returns the `{category: [subcategories]}` map (`/search/facets`,
  unwrap `.categories`) for the cascading dropdowns.
- `levelFilter` (bool) shows inclusive min/max level number inputs (no callback —
  the values flow through `filters` as `levelMin`/`levelMax`); works on both
  CreatureSearch and ItemSearch.
- `search` must resolve to an array (`[]` for no matches). If it rejects, or resolves
  to anything else (`null` included), the list says the search didn't load.
- **`itemPriceCp(entry, variant)` is the price of one piece** and can be a fraction of a copper (a sling
  bullet is 0.1 cp): round after multiplying by the quantity. `packSize(entry, variant)` is how many
  pieces the listed price buys (10 arrows).
- **Open a pick by `entryKey(row)`**, not `row.game_id`: two entries can share a game_id
  (the Phantasmal Minion monster and spell). `entryKey` gives the entry id, or the
  game_id when there is none, from a row, a ContentRef or an entry's JSON.
  pfsrd2-data-api takes either wherever it takes an id (except a game_id that several entries share, which
  gets a 409 with the candidates unless `?type=` is given), so pass it as `itemGameId`,
  `effectGameId` and `templateGameId` too. `current` is compared with it. Store both
  ids (521-architect `content-ref.md`, "Entry ids").
- Filter BEM classes to override: `.CreatureSearch__chip` / `__chip-input` /
  `__chip-option`, `.ItemSearch__facet-select`, `.*__level-input` (+ the same
  `__chip*` set).

### Monster Lab creatures

`LabCreatureSearch` finds Monster Lab creatures, separate from `CreatureSearch` (h1hn.20,
521-architect `lab-creatures-elsewhere.md`). The app calls the Lab (`/api/ml/search`
on its own origin, with its own token) and returns the `creatures` array. A pick
hands back the Lab's creature as it was sent; fetch `/api/ml/creatures/{id}/ref` for
its stat block (503: being rebuilt, try again; 409: no finished block).

```jsx
<LabCreatureSearch
  search={(q, { scope, levelMin, levelMax }) => labSearch(q, scope, levelMin, levelMax)} // -> creature[]
  onSelect={(c) => openRef(c.id)}
  signedIn={!!token}   // false: My creatures says "Sign in to see your Monster Lab creatures"
  onSignIn={signIn}    // optional: makes "Sign in" a button
  community            // shows the Community tab (scope 'community', no token needed);
                       // signed out, the search opens on it
  levelFilter
  current={openId}     // Lab id of the creature open beside the list
/>
```

The list shows before anything is typed; an empty one says "No Monster Lab creatures
yet" (or "No community creatures yet") until you type or set a level. A tab switch
keeps what's typed and searches it in the other tab (signed out, My creatures has no
search box, so leaving it starts empty). The rows and the list use `CreatureSearch__*`
classes; the tabs are `.LabCreatureSearch__tab` (`aria-pressed`). Only the first page
(the Lab's default 50) is shown: typing narrows it.

## Template Change Highlighting

When `patches` is provided (merged `applied_patches` from the template API), modified values are visually highlighted:

- **Inline values** (AC, saves, HP, skills, damage types): orange background + underline
- **Block sections** (abilities added by template): orange left border
- **Traits** (creature types added by template): orange badge background
- **Per-item precision**: only newly added items highlight, not existing ones

## Key Design Decisions

- **JSX in .js files** — components use `.js` extension (ported from lets-roll). Vite dev config has a custom `jsxInJs` plugin to handle this. Rollup uses `@rollup/plugin-babel`.
- **No dice dependency** — `RollableText` + `onRoll` callback replaces lets-roll's `dice.js` + `rollService`. The library never rolls dice — it fires callbacks.
- **Context over props** — `DisplayContext` provides `monsterName`, `onRoll`, `imageBaseUrl`, `changedPaths`. Components use `useDisplay()` / `useIsChanged()`. No prop threading for shared data.
- **Schema version as float** — API returns `schema_version` as a number (1.4), not a string.
- **Patch paths use JSON Pointer** (RFC 6901) — `/stat_block/defense/ac/value`. Append operations use `/-` suffix.
- **Edition auto-resolution** — the template API automatically resolves edition mismatches (requesting remastered Elite for a legacy creature uses legacy Elite). Resolution follows same-type alternates first, then curated cross-type equivalents (a remastered creature given the Book of the Dead vampire *template* gets the Monster Core vampire *family* rules). The picker list uses `applicable_to=<edition>` so paired entries never double-list while unpaired other-edition content stays available.

## Ported Components

Most components in `src/creatures/components/` were extracted from `lets-roll/app/javascript/components/components/Monsters/PF2/`.

## CSS Customization

All visual elements use BEM-style class names under `.Monster__*`. Override in your app's CSS to customize appearance.

The colors are `--pf-*` variables, each with a dark and a light value; the page's `color-scheme` picks one. An app with
no light version must say `:root { color-scheme: dark; }`, or it gets the light colors. One with both says
`light dark`. `data-pf-theme="light"` on any element forces light inside it.

### Core layout
| Class | Purpose |
|-------|---------|
| `.Monster` | Top-level stat block container |
| `.Monster__header` | Name + level row |
| `.Monster__name` | Creature name |
| `.Monster__level` | Level + edition |
| `.Monster__trait` | Trait badge (variants: `--alignment`, `--size`, `--rarity`, `--uncommon`, `--rare`, `--unique`) |

### Interactive elements
| Class | Purpose |
|-------|---------|
| `.Monster__roll` | Clickable rollable values (dice rolls) |
| `.Monster__alternateLink` | Edition switch link: a `<button>`, drawn only with `onLoadMonster` (`:focus-visible` ring) |
| `.Monster__uma-toggle` | Universal monster ability name — a `<button>` with `aria-expanded` (dotted underline; in abilities it wraps `.Monster__ability-name`) |
| `.Monster__uma-expansion` | Expanded UMA description box |
| `.Monster__uma-expansion-title` | UMA name inside expansion |
| `.Monster__collapsible` | Collapse/expand header — a `<button>` with `aria-expanded` (focus ring on `:focus-visible`) |
| `.Monster__collapse-icon` | Triangle toggle indicator (rotates when `--open`) |
| `.Monster__edit` | A value the consumer can edit — a `<button>` (dotted underline, `:focus-visible` ring) |

### Template highlighting
| Class | Purpose |
|-------|---------|
| `.Monster__changed` | Inline highlight for template-modified values |
| `.Monster__changed--block` | Block-level highlight (left border) |

### Sections and families
| Class | Purpose |
|-------|---------|
| `.Monster__section` | Section container; collapsible, except inside a sidebar |
| `.Monster__section-title` | Section heading |
| `.Monster__section-text` | Italic flavor text |
| `.Monster__sidebar` | Sidebar box (gold left border) |
| `.Monster__sidebar--<sidebar_type>` | Per-type modifier: `--additional_lore`, `--related_creatures`, `--advice_and_rules`, `--treasure_and_rewards`, `--locations`, `--geb` |
| `.Monster__sidebar-heading` | Sidebar title |
| `.Monster__sidebar-subheading` | Title of a section inside a sidebar |
| `.Monster__sidebar-type` | Type label above the title ("Related Creatures"); omitted when it equals the title |
| `.Monster__family` | Monster family container |
| `.Monster__family-title` | Family name (gold) |
| `.Monster__template` | Applied template stat block |
| `.Monster__template-title` | Template name (gold italic) |
| `.Monster__template-adjustments` | Adjustments table (gold header) |
| `.Markdown__table` | Wrapper that scrolls a wide table in rules text or notes (same gold header) |

### Stat block sections
| Class | Purpose |
|-------|---------|
| `.Monster__abilities > div` | Ability entries (hanging indent) |
| `.Monster__offense > div` | Offense entries (hanging indent) |
| `.Monster__ability_success` | Success/failure outcome indentation |
| `.Monster__hitpoints` | HP line |
| `.Monster__hazard-text` | A hazard's labelled text line (Description, Disable, Routine, Reset…) |
| `.Monster__ac` | AC value |
| `.Monster__saves` | Saving throws |
| `.Monster__skills` | Skills list |
| `.Monster__senses` | Perception + special senses |
| `.Monster__speed` | Speed line |
| `.MonsterCard` | Portrait card (currently not rendered — portraits removed pending CUP licensing) |

### ItemCard versions
An item with variants (a rune's Striking / Greater / Major) reads like the book. With no pick yet it stacks every version (a radiogroup when the consumer passes `onVariantChange`, else a read-only list). Once a version is chosen (`variant >= 0`) the card **collapses to just that version** — rendered as the item — with a "change version" control to reopen the full choice. Arrow keys rove the highlight; Enter/Space/click lock in. `heading` replaces the chosen version's name in the header only, for an item the GM has named.

| Class | Purpose |
|-------|---------|
| `.Monster__variants` | Version list container (radiogroup or list) |
| `.Monster__variant` | One version row |
| `.Monster__variant--selectable` | Applied when the row is a selectable radio |
| `.Monster__variant--selected` | The highlighted version (accent) |
| `.Monster__variant-radio` | The ○ / ● selection dot |
| `.Monster__variant-name` / `-level` / `-price` / `-text` | Per-version fields |
| `.Monster__variant-change` | "change version" control on a locked (collapsed) card |

## Testing

Node's built-in test runner. No Jest, no Vitest, no assertion libs beyond `node:assert`.

```bash
npm test
```
