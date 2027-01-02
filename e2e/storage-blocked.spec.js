import { test, expect } from '@playwright/test'
import { searchAndSelect } from './helpers/harness.js'

// eupk9: with the browser's site storage blocked, reading window.localStorage throws, and the page stayed blank.
// On a local server this says something only with sign-in set up: start it with VITE_OIDC_AUTHORITY and VITE_OIDC_CLIENT_ID.
test('with site storage blocked, a search still opens a creature', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, { get() { throw new DOMException('Access is denied for this document.', 'SecurityError') } })
    }
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const asked = []
  page.on('request', (r) => { if (new URL(r.url()).searchParams.get('prompt') === 'none') asked.push(r.url()) })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')

  expect(errors, 'no page error').toEqual([])
  expect(asked, 'the quiet sign-in check can’t work here, so it isn’t tried').toEqual([])
})
