import { test, expect } from '@playwright/test'
import { searchAndSelect, trackApiErrors } from './helpers/harness.js'

const applyTemplate = async (page) => {
  // Pick a real template (skip the disabled "+ Add template" placeholder).
  // The template list loads via a paginated fetch that only STARTS once the
  // creature is selected, so web-first WAIT for a real option to exist before
  // reading — allTextContents() is a one-shot read and would otherwise race the
  // fetch (flaky against a cold Lambda).
  const select = page.getByTestId('template-select')
  const realOptions = select.locator('option:not([disabled])')
  await expect(realOptions.first()).toBeAttached() // gates on the fetch landing
  const optionLabels = await realOptions.allTextContents()
  expect(optionLabels.length, 'the creature should have applicable templates').toBeGreaterThan(0)
  // Prefer Elite (universal adjustment) for a stable, always-present choice.
  const choice = optionLabels.find((l) => /elite/i.test(l)) || optionLabels[0]
  await select.selectOption({ label: choice })
}

// quck: the stack in a share link names the template by its entry id.
test('a share link restores the applied template', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await applyTemplate(page)
  await expect(statBlock.locator('.Monster__changed').first()).toBeVisible()

  const stack = new URL(page.url()).searchParams.get('stack')
  const [entry] = JSON.parse(Buffer.from(stack, 'base64url').toString())
  expect(entry.g).toMatch(/^[0-9a-f]{8}-/)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('stat-block').locator('.Monster__template-title').first()).toBeVisible()
  expect(new URL(page.url()).searchParams.get('stack')).toBe(stack)
})

// Applying a template must (a) re-render the stat block via the templates/apply
// API and (b) highlight what changed — the library's headline feature. We assert
// the .Monster__changed highlight class appears, which only the patches prop
// produces, so this proves the whole apply→merge-patches→highlight chain.
test('applying a template highlights the changed values', async ({ page }) => {
  const apiErrors = trackApiErrors(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await expect(statBlock.locator('.Monster__changed')).toHaveCount(0) // nothing changed yet
  await applyTemplate(page)

  // The applied template highlights at least one modified value.
  await expect(statBlock.locator('.Monster__changed').first()).toBeVisible()

  // …and the library renders the template's OWN section (from templateData, which
  // applyTemplate now fetches — no consumer-side gathering).
  await expect(statBlock.locator('.Monster__template-title')).toBeVisible()
  await expect(statBlock.locator('.Monster__template-title').first()).toContainText('Template')

  expect(apiErrors, 'no pfsrd2 API call should 4xx/5xx').toEqual([])
})

test('a collapsible header opens and closes from the keyboard', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await applyTemplate(page)

  const header = statBlock.getByRole('button', { name: /Template$/ }).first()
  await expect(header).toHaveAttribute('aria-expanded', 'false')

  await header.focus()
  await page.keyboard.press('Enter')
  await expect(header).toHaveAttribute('aria-expanded', 'true')
  const bodyId = await header.getAttribute('aria-controls')
  await expect(page.locator(`[id="${bodyId}"]`)).toBeVisible()

  await page.keyboard.press('Space')
  await expect(header).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator(`[id="${bodyId}"]`)).toHaveCount(0)
})
