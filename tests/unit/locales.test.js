// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import ptBR from '../../src/locales/pt-BR.json'
import enUS from '../../src/locales/en-US.json'
import esLA from '../../src/locales/es-LA.json'

const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort()

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.(vue|js)$/.test(e.name) ? [`${dir}/${e.name}`] : [])
}

describe('catalogues', () => {
  it('pt-BR, en-US and es-LA have the same messages', () => {
    expect(keys(enUS)).toEqual(keys(ptBR))
    expect(keys(esLA)).toEqual(keys(ptBR))
  })

  it('every message the code asks for exists', () => {
    const all = new Set(keys(ptBR))
    const used = sources('src').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\bt\('([a-z_.A-Z0-9-]+)'/g)].map((m) => m[1]))
    expect(used.filter((k) => !all.has(k))).toEqual([])
  })

  it('components carry no styles of their own', () => {
    const styled = sources('src').filter((f) => /<style|style="/.test(readFileSync(f, 'utf8')))
    expect(styled).toEqual([])
  })
})
