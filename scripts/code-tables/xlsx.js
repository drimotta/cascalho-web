// SPDX-License-Identifier: AGPL-3.0-only
// Just enough of a spreadsheet reader for the government's annexes: the
// zip's central directory, then each sheet's cells by column letter.
import { inflateRawSync } from 'node:zlib'

function unzip(buffer) {
  let end = buffer.length - 22
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip file')
  const count = buffer.readUInt16LE(end + 10)
  let at = buffer.readUInt32LE(end + 16)
  const files = {}
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(at + 10)
    const size = buffer.readUInt32LE(at + 20)
    const nameLength = buffer.readUInt16LE(at + 28)
    const extra = buffer.readUInt16LE(at + 30)
    const comment = buffer.readUInt16LE(at + 32)
    const local = buffer.readUInt32LE(at + 42)
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLength)
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28)
    const data = buffer.subarray(start, start + size)
    files[name] = () => (method === 0 ? data : inflateRawSync(data)).toString('utf8')
    at += 46 + nameLength + extra + comment
  }
  return files
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const unescape = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m)
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescape(m[1])).join('')
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]

// {sheet name: [{A: text, B: text, ...} per row]}
export function readSheets(buffer) {
  const files = unzip(buffer)
  const shared = files['xl/sharedStrings.xml']
    ? [...files['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
    : []
  const targets = {}
  for (const m of files['xl/_rels/workbook.xml.rels']().matchAll(/<Relationship\s[^>]*>/g)) {
    const target = attr(m[0], 'Target').replace(/^\//, '')
    targets[attr(m[0], 'Id')] = target.startsWith('xl/') ? target : `xl/${target}`
  }
  const sheets = {}
  for (const m of files['xl/workbook.xml']().matchAll(/<sheet\s[^>]*>/g)) {
    const xml = files[targets[attr(m[0], 'r:id')]]()
    sheets[unescape(attr(m[0], 'name'))] = [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((row) => {
      const cells = {}
      for (const c of (row[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const column = attr(c[1], 'r').match(/[A-Z]+/)[0]
        const type = attr(c[1], 't')
        const body = c[2] ?? ''
        const value = body.match(/<v>([\s\S]*?)<\/v>/)?.[1]
        if (type === 's') cells[column] = value === undefined ? '' : shared[Number(value)]
        else if (type === 'inlineStr') cells[column] = texts(body)
        else cells[column] = value === undefined ? '' : unescape(value)
      }
      return cells
    })
  }
  return sheets
}
