// SPDX-License-Identifier: AGPL-3.0-only
// An NFS-e from the form to the RFB and back: the page asks the server for
// the DPS, the agent signs it with the SoftHSM card and sends it, and the
// server records the NFS-e.
import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const stack = () => JSON.parse(process.env.CASCALHO_E2E)

test('issues an NFS-e through the web app, the server and the agent', async ({ page }) => {
  const { web, email, password } = stack()
  await page.goto(`${web}/`)
  await expect(page).toHaveURL(/\/login/)
  await page.locator('input[name=email]').fill(email)
  await page.locator('input[name=password]').fill(password)
  await page.locator('form button[type=submit]').click()
  await expect(page).toHaveURL(/\/payments/)
  await page.locator('select[name=locale]').selectOption('en-US')

  // The identity of the card's CNPJ and a foreign payer.
  await page.getByRole('link', { name: 'Identities' }).click()
  await page.locator('button.create-new').click()
  const identity = page.locator('.modal')
  await identity.locator('input[name=name]').fill('Empresa Teste Ltda')
  await identity.locator('textarea[name=address]').fill('Rua das Acácias, 10\nBelo Horizonte, MG')
  await identity.locator('input[name=document]').fill('12.345.678/0001-95')
  await identity.locator('input[name=municipal_registration]').fill('9876543001')
  await search(identity, 'municipality_code', 'belo horiz', 'Belo Horizonte (MG) — 3106200')
  await identity.locator('button[type=submit]').click()
  // Other specs share the stack: look for this one's row.
  await expect(page.locator('tbody tr', { hasText: 'Empresa Teste Ltda' })).toHaveCount(1)

  await page.getByRole('link', { name: 'Payers' }).click()
  await page.locator('button.create-new').click()
  const payer = page.locator('.modal')
  await payer.locator('input[name=name]').fill('Example Corp')
  await payer.locator('select[name=country]').selectOption('US')
  await payer.locator('select[name=document_kind]').selectOption('none')
  await payer.locator('select[name=no_nif_reason]').selectOption('2')
  await payer.locator('input[name=city]').fill('Austin')
  await payer.locator('input[name=state_region]').fill('Texas')
  await payer.locator('input[name=postal_code]').fill('78701')
  await payer.locator('input[name=street]').fill('Main St')
  await payer.locator('input[name=number]').fill('100')
  await payer.locator('input[name=district]').fill('Downtown')
  await payer.locator('select[name=language]').selectOption('en-US')
  await payer.locator('button[type=submit]').click()
  await expect(page.locator('tbody tr', { hasText: 'Example Corp' })).toHaveCount(1)

  // The NFS-e: amount, date, and the DPS fields of nfse-cli's example.
  await page.getByRole('link', { name: 'New NFS-e' }).click()
  await choose(page, 'identity_id', 'Empresa Teste Ltda')
  await choose(page, 'payer_id', 'Example Corp')
  await page.locator('input[name=amount]').fill('5500')
  await page.locator('input[name=competence]').fill('2026-11-01')
  // Where and what, found by name the way the government's form does.
  await search(page, 'serv/locPrest/cLocPrestacao', 'Belo Horiz', 'Belo Horizonte (MG) — 3106200')
  await search(page, 'serv/cServ/cTribNac', 'desenvolvimento de sistemas', 'Análise e desenvolvimento de sistemas. — 01.01.01')
  const fields = { tpEmit: '1', indDest: '0', 'serv/cServ/xDescServ': 'Software engineering' }
  await include(page, 'serv/cServ/cTribMun')
  fields['serv/cServ/cTribMun'] = '001'
  // The taker is abroad: the NBS code and foreign trade are asked outright
  // (Anexo I E0318, E0330), with no opt-in.
  await required(page, 'serv/cServ/cNBS')
  fields['serv/cServ/cNBS'] = '115011000'
  await required(page, 'serv/comExt')
  Object.assign(fields, {
    'serv/comExt/mdPrestacao': '4', 'serv/comExt/vincPrest': '0', 'serv/comExt/tpMoeda': '840',
    'serv/comExt/mecAFComexP': '01', 'serv/comExt/mecAFComexT': '01', 'serv/comExt/movTempBens': '1',
    'serv/comExt/mdic': '1',
    'valores/trib/tribMun/tribISSQN': '3'
  })
  for (const [name, value] of Object.entries(fields)) await set(page, name, value)
  // An export: its country may be given (E0590); nothing is retained, so
  // the retention is not asked (E0580), nor a rate (E0602).
  await include(page, 'valores/trib/tribMun/cPaisResult')
  await set(page, 'valores/trib/tribMun/cPaisResult', 'US')
  await expect(page.locator('[name="valores/trib/tribMun/tpRetISSQN"]')).toHaveCount(0)
  await expect(page.locator('[name^="valores/trib/tribMun/pAliq"]')).toHaveCount(0)
  await totals(page)
  await ibsCbs(page)

  await page.locator('button.preview').click()
  const preview = page.locator('.modal')
  await expect(preview).toContainText('Example Corp')
  await expect(preview).toContainText('5500.00')
  await preview.locator('button.submit').click()

  await expect(page.locator('.outcome')).toContainText('NFS-e issued: key 31062002123456780001950000000000012261100000000170.')
  const danfse = await page.request.get(web + await page.locator('a.danfse').getAttribute('href'))
  expect(await danfse.text()).toBe('%PDF-1.4 e2e')

  // The agent asked once, for the identity's own certificate.
  // (Other specs may have asked ADN with the card: their dialogs are not
  // the issue's.)
  const dialogs = readFileSync(stack().dialogs, 'utf8').trim().split('\n').map((l) => l.split('\t'))
  expect(dialogs.filter(([kind, title]) => kind === 'pick' && /NFS-e$/.test(title))).toHaveLength(1)

  await page.getByRole('link', { name: 'Payments' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody tr')).toContainText('Missing invoice')
  await expect(page.locator('tbody tr')).toContainText('Authorized')
})

// The federal, state and municipal tax totals: the vTotTrib choice.
async function totals(page) {
  await set(page, 'valores/trib/totTrib/choice', 'vTotTrib')
  for (const n of ['vTotTribFed', 'vTotTribEst', 'vTotTribMun']) await set(page, `valores/trib/totTrib/vTotTrib/${n}`, '0')
}

async function ibsCbs(page) {
  await include(page, 'IBSCBS')
  await include(page, 'IBSCBS/indFinal')
  await set(page, 'IBSCBS/indFinal', '0')
  await include(page, 'IBSCBS/cIndOp')
  await set(page, 'IBSCBS/cIndOp', '100502')
  await set(page, 'IBSCBS/valores/trib/CST', '000')
  await set(page, 'IBSCBS/valores/trib/cClassTrib', '000001')
}

// Picks an identity or payer, when there is more than one to pick from.
async function choose(page, name, label) {
  await expect(page.locator('input[name=competence]')).toBeVisible()
  const select = page.locator(`select[name=${name}]`)
  if (await select.count()) await select.selectOption({ label })
}

// A part the rules require: asked outright, with no opt-in.
async function required(page, path) {
  await expect(page.locator(`[name="${path}/include"]`)).toHaveCount(0)
  await expect(page.locator(`[name^="${path}"]`).first()).toBeVisible()
}

// Includes an optional part: a Sim/Não question or a checkbox.
async function include(page, path) {
  const yes = page.locator(`input[type=radio][name="${path}/include"][value=yes]`)
  if (await yes.count()) await yes.check()
  else await page.locator(`input[type=checkbox][name="${path}/include"]`).check()
}

// Types into a code field searched by name and picks the suggestion; the
// field then shows the suggestion and keeps its code.
async function search(scope, name, text, option) {
  const field = scope.locator(`input[role=combobox][name="${name}"]`)
  await field.fill(text)
  await scope.getByRole('option', { name: option, exact: true }).click()
  await expect(field).toHaveValue(option)
}

// Answers a DPS field however the form asks it: radio, dropdown, a code
// typed in full into a search (taken on leaving it), or text.
async function set(page, name, value) {
  const radio = page.locator(`input[type=radio][name="${name}"][value="${value}"]`)
  if (await radio.count()) return radio.check()
  const field = page.locator(`[name="${name}"]`).first()
  if ((await field.evaluate((e) => e.tagName)) === 'SELECT') return field.selectOption(value)
  await field.fill(value)
  if ((await field.getAttribute('role')) === 'combobox') {
    await field.press('Tab')
    // Picked from a list ("Name — code"), a cTribMun ADN gave ("001 (… ISS
    // 5,00%)"), or a new cTribMun kept as typed.
    await expect(field).toHaveValue(/ — |^\d{3}( \(.*\))?$/)
  }
}
