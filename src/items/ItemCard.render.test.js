import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ItemCard from './ItemCard.js'

// Render-level tests (JSX transformed via test/support/jsx-loader.mjs). Unlike
// the pure-logic tests, these render the real component, so a regression that
// leaked a masked item's identity into the DOM would fail here.
const item = {
  name: 'Wand of Fireball',
  stat_block: {
    level: 5,
    price: { text: '340 gp', value: 340 },
    traits: [{ name: 'Evocation', classes: ['trait'] }],
    text: 'A wand that casts fireball.'
  }
}

describe('ItemCard masked variant (render)', () => {
  it('leaks none of the real item identity when masked', () => {
    const html = renderToStaticMarkup(
      <ItemCard data={item} masked maskLabel='unidentified wand' />
    )
    assert.match(html, /unidentified wand/)
    // The security contract: real name, traits, price, and description must
    // never reach the DOM for an unidentified item.
    assert.doesNotMatch(html, /Wand of Fireball/)
    assert.doesNotMatch(html, /Evocation/)
    assert.doesNotMatch(html, /340 gp/)
    assert.doesNotMatch(html, /casts fireball/)
  })

  it('falls back to a generic label when maskLabel is absent, still no leak', () => {
    const html = renderToStaticMarkup(<ItemCard data={item} masked />)
    assert.match(html, /Unidentified Item/)
    assert.doesNotMatch(html, /Wand of Fireball/)
  })

  it('renders only the mask label when the item data is blanked (non-GM view)', () => {
    assert.strictEqual(
      renderToStaticMarkup(<ItemCard masked maskLabel='a glowing rod' />),
      '<div class="Monster Monster--masked"><div class="Monster__header"><div class="Monster__name Monster__name--masked">a glowing rod</div></div></div>',
    )
    assert.match(renderToStaticMarkup(<ItemCard data={null} masked />), /Unidentified Item/)
  })

  it('still renders nothing for an unmasked card without data', () => {
    assert.strictEqual(renderToStaticMarkup(<ItemCard />), '')
  })
})

describe('ItemCard unmasked variant (render)', () => {
  it('renders the real fields', () => {
    const html = renderToStaticMarkup(<ItemCard data={item} />)
    assert.match(html, /Wand of Fireball/)
    assert.match(html, /Item 5/)
    assert.doesNotMatch(html, /Item 5\+/) // the "+" is only for version families
    assert.match(html, /340 gp/)
    assert.match(html, /casts fireball/)
  })

  it('reads top-level fields for a hand-built item with no stat_block wrapper', () => {
    const html = renderToStaticMarkup(<ItemCard data={{ name: 'Custom Blade', level: 5, price: { text: '50 gp' } }} />)
    assert.match(html, /Custom Blade/)
    assert.match(html, /Item 5/)
    assert.match(html, /50 gp/)
  })

  it('omits price, bulk, traits and text lines when they are absent', () => {
    const html = renderToStaticMarkup(<ItemCard data={{ name: 'Mystery Object', stat_block: { level: 1 } }} />)
    assert.match(html, /Mystery Object/)
    assert.doesNotMatch(html, /Price/)
    assert.doesNotMatch(html, /Bulk/)
    assert.doesNotMatch(html, /trait/i)
  })

  it('renders a level-0 item but suppresses the level line for null/undefined', () => {
    assert.match(renderToStaticMarkup(<ItemCard data={{ name: 'X', stat_block: { level: 0 } }} />), /Item 0/)
    assert.doesNotMatch(renderToStaticMarkup(<ItemCard data={{ name: 'X', stat_block: {} }} />), /Item /)
  })

  it('degrades a structured price with no display text (constructed item) instead of a bare Price label', () => {
    const html = renderToStaticMarkup(
      <ItemCard data={{ name: 'X', stat_block: { price: { value: 5, currency: 'gp' } } }} />
    )
    assert.doesNotMatch(html, /Price/)
  })
})

// A Striking rune: one item, three variants each with its own level + price.
const runeItem = {
  name: 'Striking',
  stat_block: {
    level: 4,
    price: { text: '65 gp', value: 65 },
    traits: [{ name: 'Magical', classes: ['trait'] }],
    text: 'A striking rune stores destructive magic.',
    variants: [
      { name: 'Striking', level: 4, price: { text: '65 gp' } },
      { name: 'Striking (Greater)', level: 12, price: { text: '1,065 gp' } },
      { name: 'Striking (Major)', level: 19, price: { text: '31,065 gp' } }
    ]
  }
}

const checkedCount = (html) => (html.match(/aria-checked="true"/g) || []).length

describe('ItemCard variants (render)', () => {
  it('stacks every version (book-style) with its own level + price', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} onVariantChange={() => {}} />)
    // the base header shows the family name + lowest level with a "+"
    assert.match(html, /Item 4\+/)
    // and every version is listed
    for (const [name, price] of [
      ['Striking', '65 gp'],
      ['Striking \\(Greater\\)', '1,065 gp'],
      ['Striking \\(Major\\)', '31,065 gp']
    ]) {
      assert.match(html, new RegExp(name))
      assert.match(html, new RegExp(price))
    }
  })

  it('is a keyboard radiogroup with a radio per version when selectable', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} onVariantChange={() => {}} />)
    assert.match(html, /role="radiogroup"/)
    assert.equal((html.match(/role="radio"/g) || []).length, 3)
  })

  it('shows the full choice (nothing checked) until a version is picked', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} variant={-1} onVariantChange={() => {}} />)
    assert.match(html, /role="radiogroup"/)
    assert.equal(checkedCount(html), 0) // require-a-pick
    assert.doesNotMatch(html, /Monster__variant-change/) // nothing to reopen yet
  })

  it('locks in: collapses to just the chosen version (as the item) with a change control', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} variant={2} onVariantChange={() => {}} />)
    assert.match(html, /Striking \(Major\)/) // header = the chosen version
    assert.match(html, /Item 19/) // its own level (no "+")
    assert.match(html, /31,065 gp/) // its price
    assert.doesNotMatch(html, /Item 4\+/) // not the family header
    assert.doesNotMatch(html, /role="radiogroup"/) // collapsed — no list
    assert.doesNotMatch(html, /Striking \(Greater\)/) // other versions hidden
    assert.match(html, /Monster__variant-change/) // a way back to the choice
    assert.match(html, />change version</)
  })

  it('read-only: a chosen version collapses to just it, with no change control', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} variant={1} />)
    assert.match(html, /Striking \(Greater\)/)
    assert.match(html, /Item 12/)
    assert.doesNotMatch(html, /role="radiogroup"/) // collapsed
    assert.doesNotMatch(html, /Monster__variant-change/) // not selectable → no reopen
    assert.doesNotMatch(html, /Striking \(Major\)/) // others hidden
  })

  it('read-only with no pick lists every version (reference)', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} variant={-1} />)
    assert.match(html, /role="list"/)
    assert.match(html, /Item 12/)
    assert.match(html, /Item 19/)
  })

  it('marks the radiogroup required and labels each radio by its version name only', () => {
    const html = renderToStaticMarkup(<ItemCard data={runeItem} onVariantChange={() => {}} />)
    assert.match(html, /aria-required="true"/)
    assert.equal((html.match(/aria-labelledby="/g) || []).length, 3) // one per radio
  })

  it('renders per-version text when a version has it, and omits the block when none do', () => {
    const withText = {
      name: 'Armor Potency',
      stat_block: {
        level: 5,
        traits: [{ name: 'Magical', classes: ['trait'] }],
        variants: [
          { name: 'Armor Potency (+1)', level: 5, price: { text: '160 gp' } },
          { name: 'Armor Potency (+2)', level: 11, price: { text: '1,060 gp' }, text: 'Increase the item bonus to AC by 2.' }
        ]
      }
    }
    const withHtml = renderToStaticMarkup(<ItemCard data={withText} onVariantChange={() => {}} />)
    assert.match(withHtml, /Monster__variant-text/)
    assert.match(withHtml, /item bonus to AC by 2/)
    // the runeItem versions carry no text → no per-version text block at all
    const withoutHtml = renderToStaticMarkup(<ItemCard data={runeItem} onVariantChange={() => {}} />)
    assert.doesNotMatch(withoutHtml, /Monster__variant-text/)
  })

  it('locked: renders the chosen version rules text alongside the shared flavor', () => {
    const withText = {
      name: 'Armor Potency',
      stat_block: {
        level: 5,
        traits: [{ name: 'Magical', classes: ['trait'] }],
        text: 'Magic wards deflect attacks.',
        variants: [
          { name: 'Armor Potency (+1)', level: 5, price: { text: '160 gp' } },
          { name: 'Armor Potency (+2)', level: 11, price: { text: '1,060 gp' }, text: 'Increase the item bonus to AC by 2.' }
        ]
      }
    }
    const html = renderToStaticMarkup(<ItemCard data={withText} variant={1} onVariantChange={() => {}} />)
    assert.match(html, /Armor Potency \(\+2\)/) // collapsed to the chosen version
    assert.match(html, /Magic wards deflect attacks/) // shared flavor still shows
    assert.match(html, /item bonus to AC by 2/) // the +2 version's own text
    assert.doesNotMatch(html, /role="radiogroup"/) // collapsed
  })

  it('derives the header level from the versions when the base level is absent', () => {
    const noBaseLevel = {
      name: 'Weapon Potency',
      stat_block: {
        traits: [{ name: 'Magical', classes: ['trait'] }],
        variants: [
          { name: 'Weapon Potency (+1)', level: 6, price: { text: '35 gp' } },
          { name: 'Weapon Potency (+2)', level: 10, price: { text: '935 gp' } }
        ]
      }
    }
    const html = renderToStaticMarkup(<ItemCard data={noBaseLevel} onVariantChange={() => {}} />)
    assert.match(html, /Item 6\+/) // min of [6, 10], not the (absent) base level
  })

  it('heading replaces a chosen version’s name in the header, never in the list', () => {
    const names = (html) => [...html.matchAll(/Monster__(?:variant-)?name'?"?[^>]*>([^<]+)</g)].map((m) => m[1])
    const locked = renderToStaticMarkup(<ItemCard data={runeItem} variant={1} heading='Biter' onVariantChange={() => {}} />)
    assert.deepEqual(names(locked), ['Biter'])
    const open = renderToStaticMarkup(<ItemCard data={runeItem} variant={-1} heading='Biter' onVariantChange={() => {}} />)
    assert.deepEqual(names(open), [runeItem.name, ...runeItem.stat_block.variants.map((v) => v.name)])
    assert.deepEqual(names(renderToStaticMarkup(<ItemCard data={runeItem} variant={1} />)), [runeItem.stat_block.variants[1].name])
  })

  it('has no version list for a plain item (no variants)', () => {
    const html = renderToStaticMarkup(<ItemCard data={item} />)
    assert.doesNotMatch(html, /Monster__variants/)
  })
})

describe('ItemCard variants — masking safety', () => {
  it('a masked item with variants leaks no version name/level/price and shows no radiogroup', () => {
    const html = renderToStaticMarkup(
      <ItemCard data={runeItem} masked maskLabel='mystery rune' variant={2} onVariantChange={() => {}} />
    )
    assert.match(html, /mystery rune/)
    assert.doesNotMatch(html, /Striking/) // no base OR version name
    assert.doesNotMatch(html, /31,065 gp/) // no version price
    assert.doesNotMatch(html, /Item 19/) // no version level
    assert.doesNotMatch(html, /role="radiogroup"/)
  })
})

describe('ItemCard "Varies" price (render)', () => {
  // A value:null / text:'-' price (e.g. an alchemical bomb, a rune family base)
  // must still render its text — itemPrice keeps the price object for display,
  // even though itemPriceCp returns null for summing. Guards the refactor from
  // silently blanking such prices.
  const varies = {
    name: 'Alchemical Bomb',
    stat_block: { level: 1, price: { value: null, text: '-' }, text: 'Boom.' }
  }
  it('still shows the price line for a "Varies" (value null) price', () => {
    const html = renderToStaticMarkup(<ItemCard data={varies} />)
    assert.match(html, /class="Monster__price"/) // price line rendered, not blanked
    assert.match(html, /Alchemical Bomb/)
  })
})

describe('ItemCard price notes (render)', () => {
  const price = (text, note) => ({ text, modifiers: [{ name: note }] })
  const strip = (h) => h.replace(/<[^>]+>/g, '')
  it('prints the note on the price line and on each version', () => {
    assert.match(strip(renderToStaticMarkup(<ItemCard data={{ name: 'Arrows', stat_block: { price: price('1 sp', 'price for 10') } }} />)), /Price 1 sp \(price for 10\)/)
    const variants = [{ name: 'Floor Space', price: price('3 cp', 'per day') }, { name: 'Suite', price: price('1 gp', 'per day') }]
    const lodging = { name: 'Lodging', stat_block: { variants } }
    assert.match(strip(renderToStaticMarkup(<ItemCard data={lodging} />)), /Price 3 cp \(per day\).*Price 1 gp \(per day\)/)
    assert.match(strip(renderToStaticMarkup(<ItemCard data={lodging} variant={1} />)), /Price 1 gp \(per day\)/)
  })
})

// sxgp: a weapon card prints the book's lines (pfsrd2-data weapons/player_core).
describe('ItemCard weapon lines', () => {
  const html = (sb) => renderToStaticMarkup(<ItemCard data={{ name: 'W', stat_block: sb }} />)
  const strip = (h) => h.replace(/<[^>]+>/g, '')

  it('longsword: Versatile P, Category, Hands, Group', () => {
    const t = strip(html({
      traits: [{ name: 'Versatile', value: 'P' }],
      statistics: { category: 'Martial' },
      offense: { weapon_modes: [{ weapon_type: 'Melee', hands: '1', weapon_group: { name: 'Sword' },
        damage: [{ formula: '1d8', damage_type: 'slashing' }] }] },
    }))
    assert.match(t, /Versatile P/)
    assert.match(t, /Category Martial/)
    assert.match(t, /Hands 1; Group Sword/)
    assert.doesNotMatch(t, /Melee/, 'a single mode is not labelled')
  })

  it('says which damage is persistent (3ilr6), and prints a damage that is only a note', () => {
    const damage = (d) => strip(html({ offense: { weapon_modes: [{ damage: d }] } }))
    assert.match(damage([{ formula: '1d8', damage_type: 'slashing' }, { formula: '1d6', damage_type: 'bleed', persistent: true }]),
      /Damage 1d8 slashing plus 1d6 persistent bleed/)
    assert.match(damage([{ notes: 'varies' }]), /Damage varies/) // the alchemical bomb
  })

  it('longbow: Range, Reload 0, Ammunition', () => {
    const t = strip(html({
      offense: { weapon_modes: [{ weapon_type: 'Ranged', hands: '1+', weapon_group: { name: 'Bow' },
        range: { text: '100 ft.' }, reload: { value: 0 }, ammunition: { text: 'Arrows' } }] },
    }))
    assert.match(t, /Hands 1\+; Range 100 ft\.; Reload 0; Ammunition Arrows; Group Bow/)
  })

  it('labels each mode of a combination weapon, hands from statistics', () => {
    const t = strip(html({
      statistics: { hands: '2' },
      offense: { weapon_modes: [{ weapon_type: 'Melee' }, { weapon_type: 'Ranged' }] },
    }))
    assert.match(t, /Melee.*Hands 2.*Ranged.*Hands 2/)
  })
})

describe('ItemCard activations', () => {
  const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
  const act = (a) => ({ name: 'Activate', subtype: 'activation', ability_type: 'offensive', ...a })
  const card = (stat_block, props) => plain(renderToStaticMarkup(<ItemCard data={{ name: 'Thing', stat_block }} {...props} />))
  const interact = { action_type: { name: 'One Action' }, activation_types: [{ value: 'command' }, { value: 'interact' }] }

  it('prints the name, cost, traits, frequency, trigger and effect after the description', () => {
    const text = card({ text: 'A suit.', statistics: { abilities: [
      act({ action_type: { name: 'One Action' }, activation_name: 'Glide', traits: [{ name: 'Manipulate' }], frequency: 'once per day', effect: 'You Fly.', success: 'You soar.' }),
      act({ activation_time: '10 minutes', activation_types: [{ value: 'envision' }], effect: 'You rest.' }),
    ] } })
    assert.match(text, /A suit\. ?Activate—Glide A \(manipulate\); Frequency once per day; Effect You Fly\. ?Success You soar\. ?Activate 10 minutes, envision; Effect You rest\./)
  })

  it('puts an activation with no effect of its own before the description', () => {
    assert.match(card({ text: 'You heal.', statistics: { abilities: [act(interact)] } }), /Activate A command, interact ?You heal\./)
  })

  it('shows a version’s own activations, listed and chosen', () => {
    const stat_block = {
      text: 'A star.', statistics: { abilities: [act({ effect: 'Base.' })] },
      variants: [{ name: 'Star' }, { name: 'Star (Greater)', statistics: { abilities: [act({ effect: 'Bigger.' })] } }],
    }
    assert.match(card(stat_block), /Base\..*Star \(Greater\).*Bigger\./)
    assert.match(card(stat_block, { variant: 1 }), /Base\..*Bigger\./)
    assert.doesNotMatch(card(stat_block, { variant: 0 }), /Bigger/)
  })

  it('puts a version’s activation with no effect before its text, listed and chosen', () => {
    const stat_block = { variants: [{ name: 'Lesser' }, { name: 'Greater', text: 'You heal.', statistics: { abilities: [act(interact)] } }] }
    for (const props of [{}, { variant: 1 }]) assert.match(card(stat_block, props), /Activate A command, interact ?You heal\./)
  })

  it('puts an ability the item grants after the description, even with no effect', () => {
    const abilities = [{ name: 'Energy Breath', subtype: 'ability', action_type: { name: 'One Action' } }]
    assert.match(card({ text: 'You breathe.', statistics: { abilities } }), /You breathe\. ?Energy Breath A/)
  })

  it('prints the frequency even when the effect says the same', () => {
    assert.match(card({ statistics: { abilities: [act({ frequency: 'once per day', effect: 'You can do it once per day.' })] } }), /; Frequency once per day; Effect/)
  })

  it('has no space between the action cost and ";"', () => {
    const text = (name) => card({ statistics: { abilities: [act({ action_type: { name }, effect: 'You Fly.' })] } })
    assert.match(text('Two Actions'), /Activate D; Effect/)
    assert.match(text('One or Two Actions'), /Activate A or D; Effect/)
  })

  it('names the action cost for a screen reader', () => {
    const html = (name) => renderToStaticMarkup(<ItemCard data={{ name: 'Thing', statistics: { abilities: [act({ action_type: { name } })] } }} />)
    for (const name of ['One Action', 'One or Two Actions']) assert.match(html(name), new RegExp(`role="img" aria-label="${name}"`))
  })

  it('shows none on a masked item', () => {
    assert.doesNotMatch(card({ statistics: { abilities: [act({ effect: 'Secret.' })] } }, { masked: true }), /Activate|Secret/)
  })
})

describe('ItemCard sections (c6ax)', () => {
  const data = {
    name: 'Cold Iron',
    stat_block: {
      text: 'Weapons made from cold iron are deadly.',
      variants: [{ name: 'Cold Iron Chunk', level: 2, text: 'A chunk.' }, { name: 'Cold Iron Ingot', level: 2 }],
      sections: [{ name: 'Cold Iron Items', text: '| Items | BT |\n| --- | --- |\n| Thin | 10 |', sections: [{ name: 'Material Uses', text: '*Cold Iron Armor*' }] }, { name: '', text: 'Rules for Special Materials' }],
      statistics: { abilities: [{ name: 'Activate', effect: 'It glows.' }] },
    },
  }
  const html = (props) => renderToStaticMarkup(<ItemCard data={data} {...props} />)

  it('prints them, nested ones too, between the text and the versions', () => {
    assert.match(html(), /deadly\.[^]*It glows\.[^]*Cold Iron Items[^]*<th>BT<\/th>[^]*Material Uses[^]*Cold Iron Armor[^]*Rules for[^]*Cold Iron Chunk/)
    assert.strictEqual(html().match(/Monster__section-title/g).length, 2) // none for the nameless one
  })

  it('keeps them once a version is chosen', () => {
    assert.match(html({ variant: 0 }), /Material Uses[^]*A chunk\./)
  })

  it('shows none on a masked item', () => {
    assert.doesNotMatch(html({ masked: true }), /Cold Iron|Material Uses/)
  })
})
