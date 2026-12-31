import { test, expect } from '@playwright/test'
import { GROUPS } from '../dev/rulesSearch.js'

// rkqgy: one search over every kind of rules entry.
const box = (page) => page.getByTestId('rules-search')
const rows = (page) => page.getByTestId('search-result')
const note = (page) => page.locator('.rules-list [role=status]')

test('every type the API searches is on a button', async ({ request, baseURL }) => {
  const types = (await (await request.get(`${baseURL}/api/pfsrd2/types`)).json()).map((t) => t.type).filter((t) => t !== 'license' && t !== 'sources')
  const on = new Set(GROUPS.flatMap((g) => g.types))
  expect(types.filter((t) => !on.has(t)), 'shown under World until someone places them (dev/rulesSearch.js)').toEqual([])
})

test('a legacy name finds the pair, and each edition opens the other in place', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await box(page).fill('magic missile')
  await expect(rows(page).first()).toContainText('Force Barrage')
  await page.getByRole('button', { name: 'Open Magic Missile (legacy)' }).click()
  const name = page.locator('.rules-entry .Monster__name').first()
  await expect(name).toContainText('Magic Missile')
  await page.getByRole('button', { name: '→ Remastered' }).click()
  await expect(name).toContainText('Force Barrage')
  await page.goBack()
  await expect(name).toContainText('Magic Missile')
})

test("a button's number is how many it lists, and an item filter doesn't zero the others", async ({ page }) => {
  await page.goto('/?type=Items&q=shield&category=Runes', { waitUntil: 'domcontentloaded' })
  const feats = page.getByTestId('type-Feats')
  await expect(feats).toHaveText(/\d/)
  await expect(feats).toBeEnabled()
  const n = (await feats.innerText()).replace(/\D/g, '')
  await page.goto('/?type=Feats&q=shield')
  await expect(note(page)).toHaveText(new RegExp(`^${n} results`))
})

test('the address keeps the search; more results and the open entry survive Back', async ({ page }) => {
  await page.goto('/?q=goblin&type=Creatures&min=1&max=5', { waitUntil: 'domcontentloaded' })
  await expect(note(page)).toContainText('Entries with no level are left out.')
  await page.goto('/?q=shield')
  await expect(rows(page)).toHaveCount(50)
  await page.getByRole('button', { name: 'Show 50 more' }).click()
  await expect(rows(page)).toHaveCount(100)
  await rows(page).nth(70).click()
  await expect(page.locator('.rules-entry .Monster').first()).toBeVisible()
  await page.goBack()
  await expect(page.locator('.rules.is-open')).toHaveCount(0)
  await expect(rows(page)).toHaveCount(100)
})

test('a trait on an open entry finds the others that have it', async ({ page }) => {
  await page.goto('/?q=imp&type=Creatures', { waitUntil: 'domcontentloaded' })
  await rows(page).first().click()
  await page.locator('.rules-entry button.Monster__trait', { hasText: /^Fiend$/i }).click()
  await expect(page).toHaveURL(/trait=Fiend/)
  await expect(box(page)).toHaveValue('')
  await expect(rows(page)).toHaveCount(50)
})

test('says so when nothing matches, when an entry is gone and when the search fails', async ({ page }) => {
  await page.goto('/?entry=not-an-entry', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.rules-entry')).toContainText('That entry isn’t here any more.')
  await box(page).fill('zzzqx')
  await expect(note(page)).toHaveText('Nothing matches “zzzqx”.')
  await page.route('**/api/pfsrd2/search?*q=orc*', (r) => r.abort())
  await box(page).fill('orc')
  await expect(note(page)).toHaveText('The search didn’t answer.')
  await page.unroute('**/api/pfsrd2/search?*q=orc*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(rows(page).first()).toBeVisible()
})
