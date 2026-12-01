// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, reactive, ref } from 'vue'
import { createAppI18n } from '../../src/i18n.js'
import DpsElement from '../../src/components/DpsElement.vue'
import { loadTable } from '../../src/lib/code-tables.js'

const leaf = (name, min = 1, max = 1) => ({ name, min, max, type: 'T', items: [] })

function render(node, values, locale = 'en-US', props = {}) {
  return mount(DpsElement, { props: { node, values, ...props }, global: { plugins: [createAppI18n(locale)] } })
}

describe('a DPS element', () => {
  it('repeats a group, each with its own fields', async () => {
    const node = { name: 'gCobranca', min: 1, max: 20, type: 'T', items: [leaf('vCobranca')] }
    const values = reactive({ gCobranca: [{ vCobranca: '' }] })
    const wrapper = render(node, values)
    await wrapper.find('input[name="gCobranca[0]/vCobranca"]').setValue('10')
    await wrapper.find('button.add-another').trigger('click')
    await wrapper.find('input[name="gCobranca[1]/vCobranca"]').setValue('20')
    expect(values.gCobranca).toEqual([{ vCobranca: '10' }, { vCobranca: '20' }])
    await wrapper.findAll('button.remove')[0].trigger('click')
    expect(values.gCobranca).toEqual([{ vCobranca: '20' }])
    expect(wrapper.find('button.remove').exists()).toBe(false)
  })

  it('repeats a field', async () => {
    const values = reactive({ xItemPed: [''] })
    const wrapper = render(leaf('xItemPed', 1, 99), values)
    await wrapper.find('button.add-another').trigger('click')
    await wrapper.find('input[name="xItemPed[1]"]').setValue('B')
    expect(values.xItemPed).toEqual(['', 'B'])
  })

  it('labels a field in the page language, with the official description as help', () => {
    const node = { ...leaf('cLocPrestacao'), doc: 'Código do município onde o serviço foi prestado (tabela do IBGE)' }
    const english = render(node, reactive({ cLocPrestacao: '' }))
    expect(english.find('.field-label').text()).toBe('Municipality where provided (IBGE code)')
    expect(english.find('.field-hint').text()).toBe('Código do município onde o serviço foi prestado (tabela do IBGE)')
    // Behind a "?" beside the label, so showing it never moves the fields
    // below (which made clicks miss the next checkbox).
    const tip = english.find('.help-tip')
    expect(tip.attributes('tabindex')).toBe('0')
    expect(tip.find('.field-hint').exists()).toBe(true)
    const portuguese = render(node, reactive({ cLocPrestacao: '' }), 'pt-BR')
    expect(portuguese.find('.field-label').text()).toBe('Município da prestação (código IBGE)')
  })

  it('labels groups, choices and optional parts', () => {
    const node = {
      name: 'serv', min: 1, max: 1, type: 'T', items: [
        { choice: [leaf('cLocPrestacao'), leaf('cPaisPrestacao')], optional: false },
        { name: 'comExt', min: 0, max: 1, type: 'T', items: [leaf('nDUE')] }
      ]
    }
    const wrapper = render(node, reactive({ serv: { cLocPrestacao: '' } }), 'es-LA')
    expect(wrapper.find('legend').text()).toBe('Servicio prestado')
    expect(wrapper.findAll('option').map((o) => o.text())).toEqual([
      'Municipio de la prestación (código IBGE)', 'País de la prestación (código ISO)'
    ])
    expect(wrapper.find('.dps-include').text()).toContain('Comercio exterior')
  })

  it('falls back to the element name when there is no label', () => {
    const wrapper = render(leaf('xNovoCampo'), reactive({ xNovoCampo: '' }))
    expect(wrapper.find('.field-label').text()).toBe('xNovoCampo')
    expect(wrapper.find('.field-hint').exists()).toBe(false)
  })
})

describe('a simpler DPS form', () => {
  const group = (name, items, min = 1) => ({ name, min, max: 1, type: 'T', items })

  it('shows a choice of fields as a picker beside one input, with no "one of" box', async () => {
    const node = { choice: [leaf('CNPJ'), leaf('CPF')], optional: false }
    const values = reactive({ CNPJ: '' })
    const wrapper = render(node, values, 'pt-BR')
    expect(wrapper.find('legend').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Um de')
    const row = wrapper.find('.dps-choice-row')
    expect(row.find('select[name="choice"]').exists()).toBe(true)
    await row.find('input[name="CNPJ"]').setValue('12345678000190')
    expect(values.CNPJ).toBe('12345678000190')
    expect(wrapper.findAll('.field-label')).toHaveLength(0)
  })

  it('shows the fields of a chosen group in place, without another box', async () => {
    const node = { choice: [group('endNac', [leaf('cMun')]), group('endExt', [leaf('xCidade')])], optional: false }
    const values = reactive({ endNac: { cMun: '' } })
    const wrapper = render(node, values)
    expect(wrapper.find('fieldset').exists()).toBe(false)
    await wrapper.find('select').setValue('endExt')
    await wrapper.find('input[name="endExt/xCidade"]').setValue('Lisboa')
    expect(values).toEqual({ endExt: { xCidade: 'Lisboa' } })
  })

  it('names an optional field once, on its checkbox', async () => {
    const values = reactive({})
    const wrapper = render(leaf('fone', 0), values, 'pt-BR')
    const include = wrapper.find('input[name="fone/include"]')
    expect(wrapper.find('.dps-include').text()).toBe('Telefone')
    await include.setValue(true)
    await wrapper.find('input[name="fone"]').setValue('5511999999999')
    expect(values.fone).toBe('5511999999999')
    expect(wrapper.text().match(/Telefone/g)).toHaveLength(1)
  })

  it('puts an optional group\'s checkbox in its title', async () => {
    const values = reactive({})
    const wrapper = render(group('subst', [leaf('xMotivo')], 0), values, 'pt-BR')
    expect(wrapper.find('legend input[name="subst/include"]').exists()).toBe(true)
    expect(wrapper.find('legend').text()).toBe('NFS-e substituída')
    expect(wrapper.find('input[name="subst/xMotivo"]').exists()).toBe(false)
    await wrapper.find('input[name="subst/include"]').setValue(true)
    expect(wrapper.find('input[name="subst/xMotivo"]').exists()).toBe(true)
    expect(wrapper.text().match(/NFS-e substituída/g)).toHaveLength(1)
  })
})

describe('fields asked the way the government\'s form asks them', () => {
  const group = (name, items, min = 1) => ({ name, min, max: 1, type: 'T', items })
  const coded = (name, codes) => ({ ...leaf(name), codes: codes.map(([code, doc]) => ({ code, doc })) })
  const tpEmit = coded('tpEmit', [['1', 'Prestador'], ['2', 'Tomador'], ['3', 'Intermediário']])

  it('asks a field with a few codes as a question with one radio button each', async () => {
    const values = reactive({ tpEmit: '' })
    const wrapper = render(tpEmit, values, 'pt-BR')
    expect(wrapper.find('.field-label').text()).toBe('Você vai emitir esta NFS-e como?')
    const radios = wrapper.findAll('input[type=radio][name=tpEmit]')
    expect(radios.map((r) => r.element.closest('label').textContent.trim())).toEqual(['Prestador', 'Tomador', 'Intermediário'])
    await radios[1].setValue(true)
    expect(values.tpEmit).toBe('2')
  })

  it('names the codes in the page language', () => {
    const wrapper = render(tpEmit, reactive({ tpEmit: '1' }))
    expect(wrapper.findAll('input[type=radio]').map((r) => r.element.closest('label').textContent.trim()))
      .toEqual(['Service provider', 'Service taker', 'Intermediary'])
  })

  it('picks from a list when there are many codes, by meaning', async () => {
    const node = coded('regEspTrib', [['0', 'Nenhum'], ['1', 'Ato Cooperado (Cooperativa)'], ['2', 'Estimativa'], ['3', 'Microempresa Municipal'], ['9', 'Significado novo'], ['8', '']])
    const values = reactive({ regEspTrib: '' })
    const wrapper = render(node, values)
    const select = wrapper.find('select[name=regEspTrib]')
    expect(select.findAll('option').map((o) => o.text())).toEqual(['Choose…', 'None', 'Cooperative act (cooperative)', 'Estimate', 'Municipal micro-enterprise', 'Significado novo', '8'])
    await select.setValue('2')
    expect(values.regEspTrib).toBe('2')
  })

  it('does not ask a field that can only have one code', () => {
    const node = coded('finNFSe', [['0', 'NFS-e regular']])
    const wrapper = render(node, reactive({ finNFSe: '0' }))
    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.find('select').exists()).toBe(false)
  })

  it('picks a country by name, typed into a search', async () => {
    await loadTable('countries', 'en-US')
    const values = reactive({ cPaisPrestacao: '' })
    const wrapper = render({ ...leaf('cPaisPrestacao'), type: 'TSCodPaisISO' }, values)
    await flushPromises()
    const input = wrapper.find('input[role=combobox][name=cPaisPrestacao]')
    expect(wrapper.find('label.field-label').attributes('for')).toBe(input.attributes('id'))
    await input.setValue('united st')
    await wrapper.find('[role=option]').trigger('mousedown')
    expect(values.cPaisPrestacao).toBe('US')
  })

  it('finds a municipality by its name, keeping only the IBGE code', async () => {
    await loadTable('municipalities', 'en-US')
    const node = { ...leaf('cLocPrestacao'), type: 'TSCodMunIBGE', doc: 'Código do município onde o serviço foi prestado (tabela do IBGE)' }
    const values = reactive({ cLocPrestacao: '' })
    const wrapper = render(node, values, 'en-US', { prefix: 'serv/locPrest/' })
    await flushPromises()
    expect(wrapper.find('.field-hint').text()).toContain('tabela do IBGE')
    const input = wrapper.find('input[role=combobox][name="serv/locPrest/cLocPrestacao"]')
    await input.setValue('belo horiz')
    expect(wrapper.find('[role=option]').text()).toBe('Belo Horizonte (MG) — 3106200')
    await wrapper.find('[role=option]').trigger('mousedown')
    expect(values.cLocPrestacao).toBe('3106200')
  })

  it('finds the national service code by its description, with room for it', async () => {
    await loadTable('services', 'en-US')
    const values = reactive({ cTribNac: '' })
    const wrapper = render({ ...leaf('cTribNac'), type: 'TSCodTribNac' }, values)
    await flushPromises()
    expect(wrapper.find('.dps-field').classes()).toContain('wide')
    await wrapper.find('input[role=combobox]').setValue('desenvolvimento de sist')
    await wrapper.find('[role=option]').trigger('mousedown')
    expect(values.cTribNac).toBe('010101')
  })

  it('searches an optional code field once it is included', async () => {
    await loadTable('nbs', 'en-US')
    const values = reactive({})
    const wrapper = render({ ...leaf('cNBS', 0), type: 'TSCodNBS' }, values)
    expect(wrapper.find('input[role=combobox]').exists()).toBe(false)
    await wrapper.find('input[name="cNBS/include"]').setValue(true)
    await flushPromises()
    await wrapper.find('input[role=combobox]').setValue('1.1501.10')
    await wrapper.find('[role=option]').trigger('mousedown')
    expect(values.cNBS).toBe('115011000')
  })

  it('searches the code of a field picked in a choice, as where the service was provided', async () => {
    await loadTable('municipalities', 'en-US')
    await loadTable('countries', 'en-US')
    const node = { choice: [{ ...leaf('cLocPrestacao'), type: 'TSCodMunIBGE' }, { ...leaf('cPaisPrestacao'), type: 'TSCodPaisISO' }], optional: false }
    const values = reactive({ cLocPrestacao: '' })
    const wrapper = render(node, values, 'en-US', { prefix: 'serv/locPrest/' })
    await flushPromises()
    const row = wrapper.find('.dps-choice-row')
    const input = row.find('input[role=combobox][name="serv/locPrest/cLocPrestacao"]')
    expect(input.attributes('aria-label')).toBe('Municipality where provided (IBGE code)')
    await input.setValue('belo horiz')
    await row.find('[role=option]').trigger('mousedown')
    expect(values).toEqual({ cLocPrestacao: '3106200' })
    await row.find('select').setValue('cPaisPrestacao')
    await flushPromises()
    await row.find('input[role=combobox][name="serv/locPrest/cPaisPrestacao"]').setValue('united st')
    await row.find('[role=option]').trigger('mousedown')
    expect(values).toEqual({ cPaisPrestacao: 'US' })
  })

  it('offers the municipal service codes used before for the national code, and takes a new one', async () => {
    const remembered = vi.fn(async (cTribNac) => (cTribNac === '010101' ? [{ code: '001', name: 'Desenvolvimento de software' }] : []))
    const node = { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
    const values = reactive({ cServ: { cTribNac: '010101', cTribMun: '' } })
    const wrapper = mount(DpsElement, {
      props: { node, values, flat: true },
      global: { plugins: [createAppI18n('en-US')], provide: { municipalServiceCodes: remembered } }
    })
    await flushPromises()
    expect(remembered).toHaveBeenCalledWith('010101')
    const input = wrapper.find('input[role=combobox][name="cServ/cTribMun"]')
    await input.trigger('focus')
    expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['Desenvolvimento de software — 001'])
    await input.setValue('002')
    await input.trigger('blur')
    expect(values.cServ.cTribMun).toBe('002')
    values.cServ.cTribNac = '010201'
    await flushPromises()
    expect(remembered).toHaveBeenLastCalledWith('010201')
  })

  it('checks a municipal service code with the municipality when asked, and never blocks on it', async () => {
    const answers = [{ state: 'accepted', rate: 5, incidence: true }, { state: 'unknown_code' }, { state: 'unavailable', reason: 'agent_not_running' }]
    const check = vi.fn(async () => answers.shift())
    const node = { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
    const values = reactive({ cServ: { cTribNac: '010101', cTribMun: '' } })
    const wrapper = mount(DpsElement, {
      props: { node, values, flat: true },
      global: { plugins: [createAppI18n('en-US')], provide: { municipalServiceCodes: async () => [], checkMunicipalCode: check } }
    })
    await flushPromises()
    expect(wrapper.find('button.municipal-check').exists()).toBe(false)
    values.cServ.cTribMun = '001'
    await flushPromises()
    const button = wrapper.find('button.municipal-check')
    expect(button.text()).toBe('Check with the municipality')
    await button.trigger('click')
    await flushPromises()
    expect(check).toHaveBeenCalledWith('010101', '001')
    expect(wrapper.find('.municipal-check-result').text()).toBe('Accepted by the municipality — ISS 5.00%')
    await button.trigger('click')
    await flushPromises()
    expect(wrapper.find('.municipal-check-result').text()).toBe('The municipality does not use this code')
    await button.trigger('click')
    await flushPromises()
    expect(wrapper.find('.municipal-check-result').text()).toBe('Could not check now (the agent is not running); you can still issue')
    values.cServ.cTribMun = '002'
    await flushPromises()
    expect(wrapper.find('.municipal-check-result').exists()).toBe(false)
  })

  it('asks why the taker or intermediary issues only when one of them does, and drops the answer otherwise', async () => {
    const coded = (name, min, codes) => ({ ...leaf(name, min), codes: codes.map((code) => ({ code, doc: code })) })
    const node = { name: 'infDPS', min: 1, max: 1, type: 'T', items: [coded('tpEmit', 1, ['1', '2', '3']), coded('cMotivoEmisTI', 0, ['1', '2', '3', '4'])] }
    const values = reactive({ infDPS: { tpEmit: '1' } })
    const wrapper = render(node, values, 'en-US', { flat: true })
    expect(wrapper.find('[name="infDPS/cMotivoEmisTI/include"]').exists()).toBe(false)
    await wrapper.find('input[type=radio][name="infDPS/tpEmit"][value="2"]').setValue(true)
    await wrapper.find('[name="infDPS/cMotivoEmisTI/include"]').setValue(true)
    await wrapper.find('input[type=radio][name="infDPS/cMotivoEmisTI"][value="1"]').setValue(true)
    expect(values.infDPS.cMotivoEmisTI).toBe('1')
    await wrapper.find('input[type=radio][name="infDPS/tpEmit"][value="3"]').setValue(true)
    expect(values.infDPS.cMotivoEmisTI).toBe('1')
    await wrapper.find('input[type=radio][name="infDPS/tpEmit"][value="1"]').setValue(true)
    expect(wrapper.find('[name="infDPS/cMotivoEmisTI/include"]').exists()).toBe(false)
    expect('cMotivoEmisTI' in values.infDPS).toBe(false)
  })

  it('asks the ISSQN fields only as Anexo I allows them for the taxation chosen', async () => {
    const coded = (name, min, codes) => ({ ...leaf(name, min), codes: codes.map((code) => ({ code, doc: code })) })
    const tribMun = { name: 'tribMun', min: 1, max: 1, type: 'T', items: [
      coded('tribISSQN', 1, ['1', '2', '3', '4']), { ...leaf('cPaisResult', 0), type: 'TSCodPaisISO' },
      coded('tpImunidade', 0, ['1', '2', '3', '4', '5']), { name: 'exigSusp', min: 0, max: 1, type: 'T', items: [leaf('nProcesso')] },
      coded('tpRetISSQN', 1, ['1', '2', '3']), leaf('pAliq', 0)
    ] }
    const values = reactive({ valores: { trib: { tribMun: { tribISSQN: '1', tpRetISSQN: '2' } } } })
    const context = computed(() => ({ root: values, identity: { simples_nacional: '3', simples_settlement: '1', special_regime: '0' }, payer: { country: 'US' } }))
    const wrapper = mount(DpsElement, {
      props: { node: tribMun, values: values.valores.trib, prefix: 'valores/trib/', flat: true },
      global: { plugins: [createAppI18n('en-US')], provide: { dpsContext: context } }
    })
    const named = (n) => wrapper.find(`[name="valores/trib/tribMun/${n}"]`)
    // Taxable, retained by the taker, ME/EPP: the rate is asked (E0621),
    // the suspension may be (E0585), the export country may not (E0591).
    expect(named('cPaisResult/include').exists()).toBe(false)
    expect(named('exigSusp/include').exists()).toBe(true)
    expect(named('pAliq').exists()).toBe(true)
    expect(named('pAliq/include').exists()).toBe(false)
    await named('exigSusp/include').setValue(true)
    await named('pAliq').setValue('2.5')

    await wrapper.find('input[type=radio][name="valores/trib/tribMun/tribISSQN"][value="3"]').setValue(true)
    // An export: its country may be given (E0590), nothing is retained
    // (E0580), no suspension (E0585) and no rate (E0602).
    expect(named('cPaisResult/include').exists()).toBe(true)
    expect(named('exigSusp/include').exists()).toBe(false)
    expect(wrapper.find('input[type=radio][name="valores/trib/tribMun/tpRetISSQN"]').exists()).toBe(false)
    expect(values.valores.trib.tribMun).toEqual({ tribISSQN: '3', tpRetISSQN: '1' })

    await wrapper.find('input[type=radio][name="valores/trib/tribMun/tribISSQN"][value="2"]').setValue(true)
    // Immunity: its kind is required, asked without an opt-in (E0592).
    expect(named('tpImunidade/include').exists()).toBe(false)
    expect(wrapper.find('select[name="valores/trib/tribMun/tpImunidade"]').exists()).toBe(true)
    expect(named('cPaisResult/include').exists()).toBe(false)
  })

  it('asks a group the rules require without the yes-or-no question, and starts it', async () => {
    const node = { name: 'serv', min: 1, max: 1, type: 'T', items: [{ name: 'comExt', min: 0, max: 1, type: 'T', items: [leaf('nDI', 0), leaf('nRE', 0), leaf('movTempBens')] }] }
    const values = reactive({ tpEmit: '1', serv: {} })
    const context = computed(() => ({ root: values, identity: {}, payer: { country: 'US' } }))
    const wrapper = mount(DpsElement, {
      props: { node, values, flat: true },
      global: { plugins: [createAppI18n('en-US')], provide: { dpsContext: context } }
    })
    await flushPromises()
    // A taker abroad: foreign trade is required (E0330).
    expect(wrapper.find('[name="serv/comExt/include"]').exists()).toBe(false)
    expect(values.serv.comExt).toEqual({ movTempBens: '' })
    await wrapper.find('input[name="serv/comExt/movTempBens"]').setValue('1')
    // No temporary goods: neither DI nor RE (E0354).
    expect(wrapper.find('[name="serv/comExt/nDI/include"]').exists()).toBe(false)
    await wrapper.find('input[name="serv/comExt/movTempBens"]').setValue('2')
    // Temporary import: the DI is required (E0352), the RE optional.
    expect(wrapper.find('input[name="serv/comExt/nDI"]').exists()).toBe(true)
    expect(wrapper.find('[name="serv/comExt/nDI/include"]').exists()).toBe(false)
    expect(wrapper.find('[name="serv/comExt/nRE/include"]').exists()).toBe(true)
  })

  it('finds the municipality\'s codes on ADN when asked, then offers them', async () => {
    let found = false
    const lookup = vi.fn(async () => (found ? [{ code: '003', name: '', detail: 'ISS 2,00%' }] : []))
    const find = vi.fn(async () => { found = true; return { state: 'found', count: 1 } })
    const node = { name: 'cServ', min: 1, max: 1, type: 'T', items: [{ ...leaf('cTribNac'), type: 'TSCodTribNac' }, { ...leaf('cTribMun', 0), type: 'TCCodTribMun' }] }
    const values = reactive({ cServ: { cTribNac: '010101', cTribMun: '' } })
    const version = ref(0)
    const wrapper = mount(DpsElement, {
      props: { node, values, flat: true },
      global: { plugins: [createAppI18n('en-US')], provide: {
        municipalServiceCodes: computed(() => { void version.value; return (c) => lookup(c) }),
        findMunicipalCodes: async (cTribNac) => { const r = await find(cTribNac); version.value++; return r }
      } }
    })
    await flushPromises()
    await wrapper.find('[name="cServ/cTribMun/include"]').setValue(true)
    const button = wrapper.find('button.municipal-find')
    expect(button.text()).toBe('Find the municipality\'s codes')
    await button.trigger('click')
    await flushPromises()
    expect(find).toHaveBeenCalledWith('010101')
    expect(wrapper.find('.municipal-find-result').text()).toBe('1 code found on ADN')
    await wrapper.find('input[role=combobox][name="cServ/cTribMun"]').trigger('focus')
    expect(wrapper.findAll('[role=option]').map((o) => o.text())).toEqual(['003 (ISS 2,00%)'])
  })

  it('says where a value came from ADN', () => {
    const values = reactive({ vServMoeda: '250.00' })
    const wrapper = mount(DpsElement, {
      props: { node: leaf('vServMoeda'), values, prefix: 'serv/comExt/' },
      global: { plugins: [createAppI18n('en-US')], provide: { prefilled: reactive(new Set(['serv/comExt/vServMoeda'])) } }
    })
    expect(wrapper.find('.prefilled').text()).toBe('From ADN')
  })

  it('keeps the municipality\'s own service code as text', () => {
    const wrapper = render({ ...leaf('cTribMun'), type: 'TSCodTribMun' }, reactive({ cTribMun: '001' }))
    expect(wrapper.find('input[name=cTribMun]').attributes('role')).toBeUndefined()
  })

  it('gives a long description a text area', async () => {
    const values = reactive({ xDescServ: '' })
    const wrapper = render({ ...leaf('xDescServ'), type: 'TSDesc2000' }, values)
    await wrapper.find('textarea[name=xDescServ]').setValue('Consultoria')
    expect(values.xDescServ).toBe('Consultoria')
  })

  it('asks for an optional part of a section with yes or no, without another box', async () => {
    const values = reactive({})
    const wrapper = render(group('interm', [leaf('xNome')], 0), values, 'pt-BR', { flat: true })
    expect(wrapper.find('fieldset').exists()).toBe(false)
    expect(wrapper.find('.field-label').text()).toBe('Há um intermediário no serviço?')
    const [yes, no] = wrapper.findAll('input[type=radio][name="interm/include"]')
    expect(no.element.checked).toBe(true)
    await yes.setValue(true)
    await wrapper.find('input[name="interm/xNome"]').setValue('Agência')
    expect(values.interm).toEqual({ xNome: 'Agência' })
  })

  it('shows a required group of a section without a box around it', () => {
    const wrapper = render(group('cServ', [leaf('cTribNac')]), reactive({ cServ: { cTribNac: '' } }), 'en-US', { flat: true })
    expect(wrapper.find('fieldset').exists()).toBe(false)
    expect(wrapper.find('input[name="cServ/cTribNac"]').exists()).toBe(true)
  })
})
