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

// quck.6.5: the API answers a shared game_id with a 409 and the entries that share it.
test('an old link to a creature that shares its game_id with a spell opens the creature', async ({ page }) => {
  const gameId = 'c7ccc714ddd6610a7a058b153db31251'
  const found = await (await page.request.get('/api/pfsrd2/search', { params: { q: 'phantasmal minion' } })).json()
  const candidates = found.results
    .filter((r) => r.game_id === gameId)
    .map(({ entry_id, type, name }) => ({ entry_id, type, name }))
    .sort((a, b) => b.type.localeCompare(a.type)) // the spell first
  expect(candidates.map((c) => c.type), 'the two share a game_id; if not, pick another pair').toEqual(['spells', 'monsters'])
  await page.route(`**/api/pfsrd2/entries/${gameId}`, (route) =>
    route.fulfill({ status: 409, json: { error: 'several entries share this id', candidates } }))

  await page.goto(`/?creature=${gameId}`, { waitUntil: 'domcontentloaded' })
  const statBlock = page.getByTestId('stat-block')
  await expect(statBlock.locator('.Monster__name')).toContainText('Phantasmal Minion')
  await expect(statBlock.locator('.Monster__ac')).toBeVisible()
})

test('a link to nothing says it could not be opened', async ({ page }) => {
  await page.goto('/?creature=no-such-entry', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Error: Could not load this entry (404).')).toBeVisible()
})

// A slow answer about a link must not replace the creature picked since.
const LINK = '2417d22a0cb7d50493da9c5520acff65' // Goblin Warrior
for (const [what, slow, answer] of [
  ['its restore', (path, n) => path.endsWith(LINK) && n === 1],
  ['its entry', (path, n) => !path.endsWith('/full') && n === 2, { status: 404, json: { error: 'not found' } }],
  ['its stat block', (path) => path.endsWith('/full')],
]) {
  test(`a link still loading ${what} leaves the creature picked since alone`, async ({ page }) => {
    let finish
    const late = new Promise((resolve) => (finish = resolve))
    let held
    let asked = 0
    const warrior = (await (await page.request.get(`/api/pfsrd2/entries/${LINK}`)).json()).entry
    await page.route((url) => [LINK, warrior.entry_id].some((id) => url.pathname.includes(`/entries/${id}`)), async (route) => {
      const { pathname } = new URL(route.request().url())
      if (held || !slow(pathname, ++asked)) return route.continue()
      held = pathname
      await late
      return answer ? route.fulfill(answer) : route.continue()
    })
    const { results } = await (await page.request.get('/api/pfsrd2/search', { params: { q: 'elite', type: 'monster_templates' } })).json()
    const stack = Buffer.from(JSON.stringify([{ g: results[0].entry_id }])).toString('base64url')
    const applied = []
    page.on('request', (r) => r.url().includes('/templates/apply') && applied.push(r.url()))
    await page.goto(`/?creature=${LINK}&stack=${stack}`, { waitUntil: 'domcontentloaded' })
    await expect.poll(() => held).toBeTruthy()
    const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
    await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === held)
    finish()
    await answered
    await page.waitForTimeout(500)
    await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
    await expect(page.getByText(/^(Error:|Loading)/)).toHaveCount(0)
    expect(applied, "the link's template").toEqual([])
  })
}

test('a bare search (no exact pick) still renders the first result', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'dragon')
  await expect(statBlock.locator('.Monster__name')).not.toBeEmpty()
})
