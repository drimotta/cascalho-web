// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../src/lib/api.js'
import { AgentError } from '../../src/lib/agent.js'
import { fakeApi, flushPromises, identity, mountView, payer } from './helpers.js'

const services = vi.hoisted(() => ({ api: null, agent: { name: 'agent' } }))
vi.mock('../../src/services.js', () => services)
const issuing = vi.hoisted(() => ({ issue: null, settle: null, recover: null, fetchDanfse: null }))
vi.mock('../../src/lib/issuing.js', () => issuing)

import StatementNewView from '../../src/views/StatementNewView.vue'
import { loadTable } from '../../src/lib/code-tables.js'

const leaf = (name, min = 1) => ({ name, min, max: 1, type: 'T', items: [] })
const schema = {
  environment: 'staging',
  generated: ['nDPS'],
  filled: ['dCompet', 'valores/vServPrest/vServ'],
  infDPS: { name: 'infDPS', min: 1, max: 1, type: 'T', items: [
    leaf('nDPS'), leaf('dCompet'), leaf('tpEmit'),
    { name: 'serv', min: 1, max: 1, type: 'T', items: [
      { choice: [leaf('cLocPrestacao'), leaf('cPaisPrestacao')], optional: false },
      { name: 'comExt', min: 0, max: 1, type: 'T', items: [leaf('tpMoeda')] }
    ] }
  ] }
}

const built = { id: 7, dps_id: 'DPS7', status: 'built', environment: 'staging', xml: '<DPS/>',
  summary: { n_dps: '1130120000', taker_name: 'Example Corp', amount: '5500.00', competence: '2026-11-01', description: 'Software' } }

let posted
function api(extra = {}) {
  posted = []
  return fakeApi({
    'GET /dps_schema': schema,
    'GET /identities': { identities: [identity(1, 'Drimotta')] },
    'GET /payers': { payers: [payer(5, 'Example Corp')] },
    'GET /payments': { payments: [{ id: 10, status: 'missing_nfse', identity: { id: 1 }, payer: { id: 5 }, invoice: { id: 3, number: 12, due_on: '2026-12-10' } }] },
    'GET /fiscal_statements': { fiscal_statements: [{ id: 2, dps_id: 'DPS2', status: 'authorized', competence: '2026-10-01', amount: '5000.00', nfse_number: 11, payer: { id: 5, name: 'Example Corp' } }] },
    'POST /fiscal_statements': (body) => { posted.push(body); return { fiscal_statement: built } },
    'DELETE /fiscal_statements/7': null,
    ...extra
  })
}

async function fillAndPreview(wrapper) {
  await wrapper.find('input[name=amount]').setValue('5500')
  await wrapper.find('input[name=competence]').setValue('2026-11-01')
  await wrapper.find('input[name="tpEmit"]').setValue('1')
  await wrapper.find('input[name="serv/cLocPrestacao"]').setValue('3106200')
  await wrapper.find('form.statement').trigger('submit')
  await flushPromises()
}

describe('a new NFS-e', () => {
  beforeEach(() => {
    services.api = api()
    issuing.recover = vi.fn().mockResolvedValue([])
    issuing.issue = vi.fn()
    issuing.settle = vi.fn()
  })

  it('asks for the DPS fields the server does not fill in; amount and date start empty', async () => {
    // A Brazilian payer: foreign trade is optional until the place is abroad.
    services.api = api({ 'GET /payers': { payers: [{ ...payer(5, 'Cliente Nacional'), country: 'BR' }] } })
    const { wrapper } = await mountView(StatementNewView)
    expect(wrapper.find('input[name=amount]').element.value).toBe('')
    expect(wrapper.find('input[name=competence]').element.value).toBe('')
    expect(wrapper.find('input[name="tpEmit"]').exists()).toBe(true)
    expect(wrapper.find('input[name="nDPS"]').exists()).toBe(false)
    expect(wrapper.find('input[name="dCompet"]').exists()).toBe(false)
    expect(wrapper.find('input[name="serv/comExt/tpMoeda"]').exists()).toBe(false)
    await wrapper.find('input[name="serv/comExt/include"]').setValue(true)
    expect(wrapper.find('input[name="serv/comExt/tpMoeda"]').exists()).toBe(true)
    await wrapper.find('select[name="serv/choice"]').setValue('cPaisPrestacao')
    expect(wrapper.find('input[name="serv/cPaisPrestacao"]').exists()).toBe(true)
  })

  it('groups the form like the government\'s: people, service, amounts, in titled sections', async () => {
    const { wrapper } = await mountView(StatementNewView)
    expect(wrapper.findAll('nav.form-steps a').map((a) => [a.find('.step-name').text(), a.attributes('href')])).toEqual([
      ['People', '#people'], ['Service', '#service'], ['Amounts', '#values']
    ])
    const section = (id) => wrapper.find(`section.form-section[data-section=${id}]`)
    expect(section('general').find('h3').text()).toBe('General information')
    expect(section('general').find('input[name=competence]').exists()).toBe(true)
    expect(section('general').find('input[name="tpEmit"]').exists()).toBe(true)
    expect(section('provider').find('.entity-picker-row').exists()).toBe(true)
    expect(section('taker').find('.entity-picker-row').exists()).toBe(true)
    expect(section('service').find('input[name="serv/cLocPrestacao"]').exists()).toBe(true)
    expect(section('values').find('input[name=amount]').exists()).toBe(true)
  })

  it('offers the identity\'s municipal service codes for the national code chosen', async () => {
    services.api = api({
      'GET /dps_schema': { ...schema, infDPS: { ...schema.infDPS, items: [...schema.infDPS.items.slice(0, 3), { name: 'serv', min: 1, max: 1, type: 'T', items: [
        { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
      ] }] } },
      'GET /municipal_service_codes': (query) => ({ municipal_service_codes: query.c_trib_nac === '010101' ? [{ code: '001', description: 'Software', municipality_code: null }] : [] })
    })
    await Promise.all([loadTable('services', 'en-US'), loadTable('municipalities')])
    const { wrapper } = await mountView(StatementNewView)
    await wrapper.find('input[name="serv/cServ/cTribNac"]').setValue('010101')
    await wrapper.find('input[name="serv/cServ/cTribNac"]').trigger('blur')
    await wrapper.find('input[name="serv/cServ/cTribMun/include"]').setValue(true)
    await flushPromises()
    const input = wrapper.find('input[role=combobox][name="serv/cServ/cTribMun"]')
    await input.trigger('focus')
    expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['Software — 001'])
    expect(services.api.get).toHaveBeenCalledWith('/municipal_service_codes', { query: { identity_id: 1, c_trib_nac: '010101' } })
  })

  it('checks the municipal service code with the place of the service, the competence and the identity\'s card', async () => {
    services.agent.municipalRate = vi.fn().mockResolvedValue({ found: true, incidence: 'SIM', rate: 2 })
    services.api = api({
      'GET /identities': { identities: [{ ...identity(1, 'Drimotta'), municipality_code: '3106200' }] },
      'GET /dps_schema': { ...schema, infDPS: { ...schema.infDPS, items: [...schema.infDPS.items.slice(0, 3), { name: 'serv', min: 1, max: 1, type: 'T', items: [
        { name: 'locPrest', min: 1, max: 1, type: 'T', items: [{ choice: [{ ...leaf('cLocPrestacao'), type: 'TSCodMunIBGE' }, { ...leaf('cPaisPrestacao'), type: 'TSCodPaisISO' }], optional: false }] },
        { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
      ] }] } },
      'GET /municipal_service_codes': { municipal_service_codes: [] }
    })
    await Promise.all([loadTable('services', 'en-US'), loadTable('municipalities')])
    const { wrapper } = await mountView(StatementNewView)
    await wrapper.find('input[name=competence]').setValue('2026-11-01')
    const place = wrapper.find('input[name="serv/locPrest/cLocPrestacao"]')
    await place.setValue('3550308')
    await place.trigger('blur')
    const nac = wrapper.find('input[name="serv/cServ/cTribNac"]')
    await nac.setValue('010101')
    await nac.trigger('blur')
    await wrapper.find('input[name="serv/cServ/cTribMun/include"]').setValue(true)
    await flushPromises()
    const mun = wrapper.find('input[name="serv/cServ/cTribMun"]')
    await mun.setValue('003')
    await mun.trigger('blur')
    await flushPromises()
    await wrapper.find('button.municipal-check').trigger('click')
    await flushPromises()
    expect(services.agent.municipalRate).toHaveBeenCalledWith({
      environment: 'staging', municipality: '3550308', c_trib_nac: '010101', c_trib_mun: '003', date: '2026-11-01', cnpj: '12345678000195'
    })
    expect(wrapper.find('.municipal-check-result').text()).toBe('Accepted by the municipality — ISS 2.00%')
  })

  it('imports an earlier NFS-e XML: its identity, payer, amount and DPS fields, created when new', async () => {
    const answer = {
      identity: { id: 9, name: 'Empresa Nova', created: true }, payer: { id: 5, name: 'Example Corp', created: false },
      amount: '1234.56', competence: '2026-10-01', nfse_number: '7',
      content: { tpEmit: '2', serv: { cPaisPrestacao: 'US' } }
    }
    services.api = api({
      'POST /nfse_imports': (body) => { posted.push(body); return answer },
      'GET /identities': { identities: [identity(1, 'Drimotta'), identity(9, 'Empresa Nova')] }
    })
    const { wrapper } = await mountView(StatementNewView)
    const file = wrapper.find('input[type=file][name=nfse_xml]')
    Object.defineProperty(file.element, 'files', { value: [new File(['<NFSe>x</NFSe>'], 'nfse.xml', { type: 'text/xml' })] })
    await file.trigger('change')
    await flushPromises()
    expect(posted).toEqual([{ xml: '<NFSe>x</NFSe>' }])
    expect(services.api.get.mock.calls.filter(([path]) => path === '/identities')).toHaveLength(2)
    expect(wrapper.find('select[name=identity_id]').element.value).toBe('9')
    expect(wrapper.find('input[name=amount]').element.value).toBe('1234.56')
    expect(wrapper.find('input[name=competence]').element.value).toBe('')
    expect(wrapper.find('input[name="tpEmit"]').element.value).toBe('2')
    expect(wrapper.find('select[name="serv/choice"]').element.value).toBe('cPaisPrestacao')
    expect(wrapper.find('.imported').text()).toBe('NFS-e 7 imported. New identity: Empresa Nova. Payer: Example Corp.')
  })

  it('says why an XML cannot be imported', async () => {
    services.api = api({
      'POST /nfse_imports': new ApiError(422, 'invalid', 'Invalid', { xml: [{ code: 'not_nfse', message: 'This is not an NFS-e or DPS XML of the national layout.' }] })
    })
    const { wrapper } = await mountView(StatementNewView)
    const file = wrapper.find('input[type=file][name=nfse_xml]')
    Object.defineProperty(file.element, 'files', { value: [new File(['<foo/>'], 'x.xml')] })
    await file.trigger('change')
    await flushPromises()
    expect(wrapper.find('.import-error').text()).toBe('This is not an NFS-e or DPS XML of the national layout.')
  })

  it('applies the Anexo I rules with the identity and payer chosen, and leaves out sections with nothing to ask', async () => {
    services.api = api({
      'GET /payers': { payers: [{ ...payer(5, 'Example Corp'), country: 'US' }] },
      'GET /dps_schema': { ...schema, infDPS: { ...schema.infDPS, items: [...schema.infDPS.items.slice(0, 3), { name: 'serv', min: 1, max: 1, type: 'T', items: [
        { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }] },
        { name: 'comExt', min: 0, max: 1, type: 'T', items: [leaf('tpMoeda')] },
        { name: 'obra', min: 0, max: 1, type: 'T', items: [leaf('inscImobFisc', 0)] }
      ] }] } }
    })
    const { wrapper } = await mountView(StatementNewView)
    await flushPromises()
    // The payer is abroad: foreign trade is asked outright (E0330).
    expect(wrapper.find('[name="serv/comExt/include"]').exists()).toBe(false)
    expect(wrapper.find('input[name="serv/comExt/tpMoeda"]').exists()).toBe(true)
    // Not a construction service: no works section at all (E0372).
    expect(wrapper.find('[data-section=work_event]').isVisible()).toBe(false)
  })

  it('finds the municipality\'s codes on ADN with the card, and fills the rate in where the rules ask for it', async () => {
    let listed = false
    services.agent.municipalCodes = vi.fn().mockResolvedValue({ agreement: { aderenteEmissorNacional: 1 }, codes: [{ code: '003', rate: 2, incidence: 'SIM' }] })
    const coded = (name, codes, min = 1) => ({ ...leaf(name, min), codes: codes.map((code) => ({ code, doc: code })) })
    services.api = api({
      'GET /identities': { identities: [{ ...identity(1, 'Drimotta'), municipality_code: '3106200', simples_nacional: '3', simples_settlement: '1', special_regime: '0' }] },
      'GET /payers': { payers: [{ ...payer(5, 'Cliente'), country: 'BR' }] },
      'GET /dps_schema': { ...schema, infDPS: { ...schema.infDPS, items: [...schema.infDPS.items.slice(0, 3),
        { name: 'serv', min: 1, max: 1, type: 'T', items: [
          { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
        ] },
        { name: 'valores', min: 1, max: 1, type: 'T', items: [{ name: 'trib', min: 1, max: 1, type: 'T', items: [{ name: 'tribMun', min: 1, max: 1, type: 'T', items: [
          coded('tribISSQN', ['1', '2', '3', '4']), coded('tpRetISSQN', ['1', '2', '3']), leaf('pAliq', 0)
        ] }] }] }
      ] } },
      'POST /municipal_code_lists': (body) => { posted.push(body); listed = true; return {} },
      'GET /municipal_service_codes': () => ({ municipal_service_codes: listed ? [{ code: '003', description: null, municipality_code: '3106200', rate: 2 }] : [],
        adn: listed ? { agreement: { aderenteEmissorNacional: 1 }, stale: false } : null })
    })
    await Promise.all([loadTable('services', 'en-US'), loadTable('municipalities')])
    const { wrapper } = await mountView(StatementNewView)
    await wrapper.find('input[name=competence]').setValue('2026-11-01')
    await wrapper.find('input[type=radio][name="valores/trib/tribMun/tribISSQN"][value="1"]').setValue(true)
    await wrapper.find('input[type=radio][name="valores/trib/tribMun/tpRetISSQN"][value="2"]').setValue(true)
    const nac = wrapper.find('input[name="serv/cServ/cTribNac"]')
    await nac.setValue('010101')
    await nac.trigger('blur')
    await wrapper.find('input[name="serv/cServ/cTribMun/include"]').setValue(true)
    await flushPromises()
    await wrapper.find('button.municipal-find').trigger('click')
    await flushPromises()
    expect(services.agent.municipalCodes).toHaveBeenCalledWith({ environment: 'staging', municipality: '3106200', c_trib_nac: '010101', date: '2026-11-01', cnpj: '12345678000195' })
    expect(posted).toContainEqual({ municipality: '3106200', c_trib_nac: '010101', agreement: { aderenteEmissorNacional: 1 }, codes: [{ code: '003', rate: 2, incidence: 'SIM' }] })
    const mun = wrapper.find('input[role=combobox][name="serv/cServ/cTribMun"]')
    await mun.trigger('focus')
    expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['003 (Belo Horizonte · ISS 2.00%)'])
    await wrapper.find('[role=option]').trigger('mousedown')
    await flushPromises()
    // A ME/EPP settling through the Simples, the ISSQN retained: the rate is
    // asked (E0621), and ADN's fills it in.
    expect(wrapper.find('input[name="valores/trib/tribMun/pAliq"]').element.value).toBe('2.00')
    expect(wrapper.find('.prefilled').text()).toBe('From ADN')
  })

  it('records what the agent journal kept from an earlier visit', async () => {
    issuing.recover = vi.fn().mockResolvedValue(['DPS5'])
    const { wrapper } = await mountView(StatementNewView)
    expect(issuing.recover).toHaveBeenCalledWith({ api: services.api, agent: services.agent })
    expect(wrapper.text()).toContain('DPS5')
  })

  it('builds the DPS and previews what it says', async () => {
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    expect(posted[0]).toEqual({ identity_id: 1, payer_id: 5, amount: '5500.00', competence: '2026-11-01',
      content: { tpEmit: '1', serv: { cLocPrestacao: '3106200' } } })
    const modal = wrapper.find('.modal')
    expect(modal.text()).toContain('Example Corp')
    expect(modal.text()).toContain('5500.00')
    expect(modal.text()).toContain('Software')
  })

  it('links an invoice of the same parties, or reuses an earlier NFS-e', async () => {
    const { wrapper } = await mountView(StatementNewView)
    await wrapper.find('input[name=link_invoice]').setValue(true)
    await wrapper.find('select[name=invoice_id]').setValue('3')
    await wrapper.find('input[name=reuse]').setValue(true)
    await wrapper.find('select[name=reuse_id]').setValue('2')
    // Under the reuse picker, not in the steps bar, and not the "?" badge.
    expect(wrapper.find('.field.reused .reuse-hint').text()).toContain('fill in only what changes')
    expect(wrapper.find('.form-steps').text()).not.toContain('fill in only what changes')
    await wrapper.find('input[name=amount]').setValue('6000')
    await wrapper.find('input[name=competence]').setValue('2026-12-01')
    await wrapper.find('form.statement').trigger('submit')
    await flushPromises()
    expect(posted[0]).toEqual({ identity_id: 1, payer_id: 5, amount: '6000.00', competence: '2026-12-01',
      invoice_id: 3, reuse_id: 2, content: {} })
  })

  it('discards the built DPS when the preview is cancelled', async () => {
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    await wrapper.find('.modal button.cancel').trigger('click')
    await flushPromises()
    expect(services.api.delete).toHaveBeenCalledWith('/fiscal_statements/7')
    expect(wrapper.find('.modal').exists()).toBe(false)
  })

  it('issues through the agent and shows the key and the DANFSe', async () => {
    issuing.issue = vi.fn().mockResolvedValue({ outcome: 'authorized', messages: [], statement: { ...built, status: 'authorized', chave_acesso: 'KEY1', danfse: true } })
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    await wrapper.find('.modal button.submit').trigger('click')
    await flushPromises()
    expect(issuing.issue).toHaveBeenCalledWith({ api: services.api, agent: services.agent, statement: built })
    expect(wrapper.text()).toContain('NFS-e issued: key KEY1.')
    expect(wrapper.find('a.danfse').attributes('href')).toBe('/api/fiscal_statements/7/danfse')
  })

  it('offers to fetch a DANFSe the agent could not, with the identity\'s certificate', async () => {
    const authorized = { ...built, status: 'authorized', chave_acesso: 'KEY1', danfse: false }
    issuing.issue = vi.fn().mockResolvedValue({ outcome: 'authorized', messages: [], statement: authorized })
    issuing.fetchDanfse = vi.fn().mockResolvedValue({ ...authorized, danfse: true })
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    await wrapper.find('.modal button.submit').trigger('click')
    await flushPromises()
    expect(wrapper.find('a.danfse').exists()).toBe(false)
    await wrapper.find('button.fetch-danfse').trigger('click')
    await flushPromises()
    expect(issuing.fetchDanfse).toHaveBeenCalledWith({ api: services.api, agent: services.agent, statement: authorized, cnpj: '12345678000195' })
    expect(wrapper.find('a.danfse').exists()).toBe(true)
  })

  for (const [code, message] of [
    ['agent_not_running', 'The agent is not running on this computer.'],
    ['pin', 'Wrong PIN.'],
    ['certificate_mismatch', 'The certificate you chose is not this identity\'s CNPJ.'],
    ['token', 'A problem with the card or the certificate.']
  ]) {
    it(`explains a ${code} error and lets the same DPS be tried again`, async () => {
      issuing.issue = vi.fn().mockRejectedValue(new AgentError(code, 'x'))
      const { wrapper } = await mountView(StatementNewView)
      await fillAndPreview(wrapper)
      await wrapper.find('.modal button.submit').trigger('click')
      await flushPromises()
      expect(wrapper.find('.modal [role=alert]').text()).toContain(message)
      expect(wrapper.find('.modal button.submit').exists()).toBe(true)
    })
  }

  it('shows the RFB\'s reasons for a rejection', async () => {
    issuing.issue = vi.fn().mockResolvedValue({ outcome: 'rejected', messages: ['E0014 duplicated DPS'], statement: null })
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    await wrapper.find('.modal button.submit').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('The RFB rejected the DPS:')
    expect(wrapper.text()).toContain('E0014 duplicated DPS')
  })

  it('looks up an unknown outcome at the RFB', async () => {
    issuing.issue = vi.fn().mockResolvedValue({ outcome: 'unknown', messages: [], statement: null })
    issuing.settle = vi.fn().mockResolvedValue({ outcome: 'authorized', messages: [], statement: { ...built, chave_acesso: 'KEY2' } })
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    await wrapper.find('.modal button.submit').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('It is not known whether the NFS-e was issued.')
    await wrapper.find('button.look-up').trigger('click')
    await flushPromises()
    expect(issuing.settle).toHaveBeenCalledWith({ api: services.api, agent: services.agent, statement: built })
    expect(wrapper.text()).toContain('NFS-e issued: key KEY2.')
  })

  it('offers the lookup when an earlier NFS-e of the identity is pending', async () => {
    const pending = { id: 6, dps_id: 'DPS6', status: 'unknown', environment: 'staging' }
    services.api = api({
      'POST /fiscal_statements': new ApiError(409, 'outcome_pending', 'Pending.', {}, { dps_id: 'DPS6' }),
      'GET /fiscal_statements': { fiscal_statements: [pending] }
    })
    issuing.settle = vi.fn().mockResolvedValue({ outcome: 'rejected', messages: ['E1'], statement: null })
    const { wrapper } = await mountView(StatementNewView)
    await fillAndPreview(wrapper)
    expect(wrapper.text()).toContain('NFS-e DPS6 of this identity has an unknown outcome.')
    await wrapper.find('button.look-up').trigger('click')
    await flushPromises()
    expect(issuing.settle).toHaveBeenCalledWith({ api: services.api, agent: services.agent, statement: pending })
  })
})
