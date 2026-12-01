// SPDX-License-Identifier: AGPL-3.0-only
// The official tables behind the DPS fields that take a code from a long
// list (municipalities, services, NBS, countries, the IBS and CBS codes),
// and searching them by name or code. The tables are bundled from
// src/data/code-tables (make code-tables) and loaded when first needed;
// countries are named by the browser in the page language.
import { countryOptions } from './countries.js'

const BY_TYPE = {
  TSCodMunIBGE: 'municipalities',
  TSCodTribNac: 'services',
  TSCodNBS: 'nbs',
  TSCodPaisISO: 'countries',
  TSRTCCodSitTrib: 'cst',
  TSRTCCodClassTrib: 'cclasstrib',
  TSRTCCodIndOp: 'indop'
}
// Municipality codes the XSD types as any seven digits.
const BY_NAME = { cMunDocFiscal: 'municipalities' }

const FILES = {
  municipalities: () => import('../data/code-tables/municipalities.json'),
  services: () => import('../data/code-tables/services.json'),
  nbs: () => import('../data/code-tables/nbs.json'),
  cst: () => import('../data/code-tables/cst.json'),
  cclasstrib: () => import('../data/code-tables/cclasstrib.json'),
  indop: () => import('../data/code-tables/indop.json')
}

// How the annexes write a code: 01.01.01, 1.1502.10.00.
const SHOWN = {
  services: (c) => c.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3'),
  nbs: (c) => c.replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3.$4')
}

// The table a leaf of the form takes its code from, or null. Codes listed
// in the XSD itself are asked as such.
export function tableFor(node) {
  if (node.items?.length || node.codes?.length) return null
  return BY_NAME[node.name] ?? BY_TYPE[node.type] ?? null
}

const loaded = new Map()

// [{code, name, detail?, shown}], in the table's order (by name for
// municipalities and countries, by code for the rest).
export function loadTable(table, locale) {
  const key = table === 'countries' ? `countries:${locale}` : table
  if (!loaded.has(key)) {
    const entries = table === 'countries'
      ? Promise.resolve(countryOptions(locale).map((c) => ({ code: c.code, name: c.name, shown: c.code })))
      : FILES[table]().then((m) => (m.default ?? m).entries.map(([code, name, detail]) => ({
        code, name, detail, shown: SHOWN[table]?.(code) ?? code
      })))
    loaded.set(key, entries)
  }
  return loaded.get(key)
}

// "Belo Horizonte (MG) — 3106200"; a code without a name is its code.
export function entryText(entry) {
  const code = entry.shown ?? entry.code
  const detail = entry.detail ? ` (${entry.detail})` : ''
  return entry.name ? `${entry.name}${detail} — ${code}` : `${code}${detail}`
}

export const MIN_LETTERS = 3

const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const keys = new WeakMap()
function keyOf(entry) {
  if (!keys.has(entry)) {
    const name = fold(entry.name)
    keys.set(entry, { name, words: fold(`${entry.name} ${entry.detail ?? ''}`).split(/[^\p{L}\p{N}]+/u), code: fold(entry.code) })
  }
  return keys.get(entry)
}

// The entries a text typed in a code field suggests, best first: from the
// first digit, codes that start with it (dots and spaces aside); from three
// letters, names with every word in them, those starting with it first;
// with one or two letters, letter codes (countries) that start with them.
export function search(entries, query, limit = 50) {
  const text = fold(query).trim()
  if (!text) return []
  const digits = text.replace(/[\s./-]/g, '')
  if (/^\d+$/.test(digits)) return entries.filter((e) => keyOf(e).code.startsWith(digits)).slice(0, limit)
  if (text.length < MIN_LETTERS) return entries.filter((e) => keyOf(e).code.startsWith(text)).slice(0, limit)

  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const ranked = [[], [], []]
  for (const e of entries) {
    const key = keyOf(e)
    if (!words.every((w) => key.words.some((k) => k.includes(w)))) continue
    if (key.name.startsWith(text)) ranked[0].push(e)
    else if (key.words.some((k) => k.startsWith(words[0]))) ranked[1].push(e)
    else ranked[2].push(e)
  }
  return ranked.flat().slice(0, limit)
}
