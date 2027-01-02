# @521studios/pfsrd2-display

Reusable React library for rendering Pathfinder 2e creature stat blocks from pfsrd2-data JSON.

Not published to npm (`private: true`). Consumed as a **git dependency** by
sibling apps in the 521 Studios workspace.

## Installing

```bash
npm install github:521-studios/pfsrd2-display
# or, for local development against a working copy:
npm install git+file:///path/to/pfsrd2-display
```

`dist/` is gitignored and built on install via the `prepare` script (npm
runs `prepare` for git dependencies after installing devDependencies).
Installing with `--ignore-scripts` skips `prepare` and yields an empty
package — don't.

### Peer dependencies

The consuming app must provide these itself:

```json
{
  "react": ">=18",
  "react-dom": ">=18"
}
```

### CSS

Stat block styling ships as a separate stylesheet — import it once
in your app entry point:

```js
import '@521studios/pfsrd2-display/style.css'
```

It has a dark and a light set of colors, and the page's `color-scheme` picks one. **An app with no light version
must say so**, or people whose device is set to light, and every page that sets no `color-scheme`, get the light colors:

```css
:root { color-scheme: dark; }
```

This needs `light-dark()`: Chrome 123, Firefox 120 or Safari 17.5. An app that has both says `color-scheme: light dark`. `data-pf-theme="light"` on any element forces light inside it.

## Usage

```jsx
import { CreatureStatBlock } from '@521studios/pfsrd2-display'

<CreatureStatBlock
  data={creatureJSON}
  patches={patchGroups}           // optional — from template API, enables highlighting
  onRoll={({ type, label, formula, structuredFormula }) => { /* ... */ }}
  onLoadMonster={(gameId) => { /* ... */ }}
  imageBaseUrl="/api/pfsrd2/images"  // currently unused — portraits removed pending CUP licensing
/>
```

See `CLAUDE.md` for architecture, CSS class reference, and design decisions.
