// SPDX-License-Identifier: AGPL-3.0-only
// The NFS-e form in a browser: the layout of the reuse hint, in both
// themes and on a phone, and importing an earlier NFS-e XML.
import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const stack = () => JSON.parse(process.env.CASCALHO_E2E)
// Made up, like everything in that fixture: no real company or person.
const FIXTURE = fileURLToPath(new URL('../../cascalho-server/test/fixtures/nfse-import.xml', import.meta.url))

async function newNfse(page) {
  const { web, email, password } = stack()
  await page.goto(`${web}/`)
  await page.locator('input[name=email]').fill(email)
  await page.locator('input[name=password]').fill(password)
  await page.locator('form button[type=submit]').click()
  await expect(page).toHaveURL(/\/payments/)
  await page.locator('select[name=locale]').selectOption('en-US')
  await page.getByRole('link', { name: 'New NFS-e' }).click()
  await expect(page.locator('input[name=competence]')).toBeVisible()
}

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

for (const [name, viewport, colorScheme] of [
  ['desktop, light', { width: 1280, height: 900 }, 'light'],
  ['desktop, dark', { width: 1280, height: 900 }, 'dark'],
  ['phone', { width: 375, height: 812 }, 'light']
]) {
  test(`the reuse hint sits under its picker, in the flow (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme })
    await newNfse(page)
    await page.locator('input[name=reuse]').check()
    const hint = page.locator('.field.reused .reuse-hint')
    await expect(hint).toBeVisible()
    const box = await hint.boundingBox()
    const picker = await page.locator('.field.reused').boundingBox()
    expect(box.width).toBeGreaterThan(Math.min(250, picker.width - 1))
    for (const heading of await page.locator('.form-steps, .form-step > h2, .form-section > h3').all()) {
      const other = await heading.boundingBox()
      if (other) expect(overlap(box, other), await heading.textContent()).toBe(false)
    }
  })
}

test('imports an earlier NFS-e XML: new identity and payer, amount and DPS fields', async ({ page }) => {
  await newNfse(page)
  await page.locator('input[type=file][name=nfse_xml]').setInputFiles(FIXTURE)
  await expect(page.locator('.imported')).toHaveText(
    'NFS-e 7 imported. New identity: EMPRESA FICTICIA DE SOFTWARE LTDA. New payer: Acme Widgets LLC.')
  await expect(page.locator('input[name=amount]')).toHaveValue('1234.56')
  await expect(page.locator('textarea[name="serv/cServ/xDescServ"]')).toHaveValue('Desenvolvimento de software & consultoria')
  await expect(page.locator('input[name="serv/comExt/tpMoeda"]')).toHaveValue('840')
  await expect(page.locator('select[name="serv/comExt/mdPrestacao"]')).toHaveValue('4')
  await expect(page.locator('input[name=competence]')).toHaveValue('')
})
