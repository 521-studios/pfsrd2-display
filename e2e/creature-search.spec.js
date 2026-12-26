import { test, expect } from '@playwright/test'
import { searchAndSelect, trackApiErrors } from './helpers/harness.js'

// The core consumer flow: search the pfsrd2-data-api, pick a result, and confirm
// the library renders a stat block for it. This is what every consuming app does.
test('search selects a creature and renders its stat block', async ({ page }) => {
  const apiErrors = trackApiErrors(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')

  // The rendered block is for the creature we picked.
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
  // A real stat block has the standard sections wired up.
  await expect(statBlock.locator('.Monster__ac')).toBeVisible()

  expect(apiErrors, 'no pfsrd2 API call should 4xx/5xx').toEqual([])
})

// quck: this monster and a spell share a game_id, and opening by it showed the spell.
test('a creature that shares its game_id with a spell opens as the creature, from its link too', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'phantasmal minion', 'Phantasmal Minion')
  await expect(statBlock.locator('.Monster__ac')).toBeVisible()

  await expect(page).toHaveURL(/creature=[0-9a-f]{8}-/) // an entry id
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('stat-block').locator('.Monster__ac')).toBeVisible()
})

test('an old link that carries a game_id still opens', async ({ page }) => {
  await page.goto('/?creature=2417d22a0cb7d50493da9c5520acff65', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('stat-block').locator('.Monster__name')).toContainText('Goblin Warrior')
})

test('a bare search (no exact pick) still renders the first result', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'dragon')
  await expect(statBlock.locator('.Monster__name')).not.toBeEmpty()
})
