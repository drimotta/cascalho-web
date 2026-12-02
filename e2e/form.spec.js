// SPDX-License-Identifier: AGPL-3.0-only
// The NFS-e form in a browser: the layout of the reuse hint, in both
// themes and on a phone; importing an earlier NFS-e XML; and the Anexo I
// rules in realistic cases (lib/dps-rules.js), each DPS built and checked
// by libnfse through the preview.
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
  // With only the competence left to choose, its DPS builds and libnfse
  // validates it.
  await page.locator('input[name=competence]').fill('2026-11-01')
  await page.locator('button.preview').click()
  await expect(page.locator('.form-error, .field-error')).toHaveCount(0)
  await expect(page.locator('.modal')).toContainText('Acme Widgets LLC')
  await page.locator('.modal button.cancel').click()
})

// A domestic sale: a Brazilian company paying, the ISSQN due here, not
// retained, by a provider outside the Simples (all made up).
test('a domestic NFS-e asks only what applies, and its DPS builds', async ({ page }) => {
  await newNfse(page)
  const { web } = stack()
  const identity = await (await page.request.post(`${web}/api/identities`, { data: {
    name: 'Domestica Servicos Ltda', document: '22.333.444/0001-81', municipal_registration: '1234567',
    municipality_code: '3106200', simples_nacional: '1', special_regime: '0'
  } })).json()
  const payer = await (await page.request.post(`${web}/api/payers`, { data: {
    name: 'Cliente Nacional Ltda', document_kind: 'cnpj', document: '11.222.333/0001-81', country: 'BR',
    municipality_code: '3550308', postal_code: '01310-100', street: 'Av. Paulista', number: '1000',
    district: 'Bela Vista', language: 'pt-BR'
  } })).json()
  await page.reload()
  await page.locator('select[name=identity_id]').selectOption(String(identity.identity.id))
  await page.locator('select[name=payer_id]').selectOption(String(payer.payer.id))
  await page.locator('input[name=amount]').fill('1000')
  await page.locator('input[name=competence]').fill('2026-11-01')
  await page.locator('input[type=radio][name=tpEmit][value="1"]').check()
  await page.locator('input[type=radio][name=indDest][value="0"]').check()
  const city = page.locator('input[role=combobox][name="serv/locPrest/cLocPrestacao"]')
  await city.fill('3106200')
  await city.press('Tab')
  const service = page.locator('input[role=combobox][name="serv/cServ/cTribNac"]')
  await service.fill('010101')
  await service.press('Tab')
  await page.locator('textarea[name="serv/cServ/xDescServ"]').fill('Desenvolvimento de sistemas')
  await page.locator('input[type=radio][name="valores/trib/tribMun/tribISSQN"][value="1"]').check()
  await page.locator('input[type=radio][name="valores/trib/tribMun/tpRetISSQN"][value="1"]').check()
  // Foreign trade only if wanted (E0330 does not apply); no export country
  // (E0591), no rate for a provider outside the Simples (E0617); the
  // suspension and the benefit may be given (E0585, E0533).
  await expect(page.locator('input[type=radio][name="serv/comExt/include"]').first()).toBeVisible()
  await expect(page.locator('[name^="valores/trib/tribMun/cPaisResult"]')).toHaveCount(0)
  await expect(page.locator('[name^="valores/trib/tribMun/pAliq"]')).toHaveCount(0)
  await expect(page.locator('[name="valores/trib/tribMun/exigSusp/include"]')).toBeVisible()
  // No construction or event section for software (E0372, E0392).
  await expect(page.locator('[data-section=work_event]')).toBeHidden()
  await page.locator('select[name="valores/trib/totTrib/choice"]').selectOption('vTotTrib')
  for (const n of ['vTotTribFed', 'vTotTribEst', 'vTotTribMun']) await page.locator(`input[name="valores/trib/totTrib/vTotTrib/${n}"]`).fill('0')

  await page.locator('button.preview').click()
  await expect(page.locator('.modal')).toContainText('Cliente Nacional Ltda')
  await expect(page.locator('.modal')).toContainText('1000.00')
  await page.locator('.modal button.cancel').click()
})

// The taker issuing (tpEmit 2): its motive is asked, the rejected NFS-e's
// key only for the motive "rejection" (E0029, E0034). Form only: the RFB
// refuses DPS from takers and intermediaries for now (E9996).
test('the motive and the rejected key follow who issues', async ({ page }) => {
  await newNfse(page)
  await expect(page.locator('[name="cMotivoEmisTI/include"]')).toHaveCount(0)
  await page.locator('input[type=radio][name=tpEmit][value="2"]').check()
  await page.locator('[name="cMotivoEmisTI/include"]').check()
  await expect(page.locator('[name^="chNFSeRej"]')).toHaveCount(0)
  await page.locator('input[type=radio][name=cMotivoEmisTI][value="4"]').check()
  await expect(page.locator('input[name=chNFSeRej]')).toBeVisible()
  await expect(page.locator('[name="chNFSeRej/include"]')).toHaveCount(0)
  await page.locator('input[type=radio][name=tpEmit][value="1"]').check()
  await expect(page.locator('[name^="cMotivoEmisTI"]')).toHaveCount(0)
  await expect(page.locator('[name^="chNFSeRej"]')).toHaveCount(0)
})

// The municipality's codes found on ADN through the agent, with the card's
// PIN once, then offered by their rate (the stand-in ADN has 001 and 003).
test("finds the municipality's codes on ADN and offers them", async ({ page }) => {
  await newNfse(page)
  const city = page.locator('input[role=combobox][name="serv/locPrest/cLocPrestacao"]')
  await city.fill('3106200')
  await city.press('Tab')
  const service = page.locator('input[role=combobox][name="serv/cServ/cTribNac"]')
  await service.fill('010101')
  await service.press('Tab')
  await page.locator('[name="serv/cServ/cTribMun/include"]').check()
  await page.locator('button.municipal-find').click()
  await expect(page.locator('.municipal-find-result')).toHaveText('2 codes found on ADN', { timeout: 30_000 })
  const code = page.locator('input[role=combobox][name="serv/cServ/cTribMun"]')
  await code.focus()
  await expect(page.locator('[role=option]')).toHaveText(['001 (Belo Horizonte · ISS 5.00%)', '003 (Belo Horizonte · ISS 2.00%)'])
})
