// SPDX-License-Identifier: AGPL-3.0-only
// Downloads the official tables behind the NFS-e form's code fields and
// writes them to src/data/code-tables, each with where and when it came
// from. Run by `make code-tables`. The annexes' file names carry their
// version: when gov.br/nfse publishes a new one, update its URL here.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSheets } from './xlsx.js'
import { classTribs, indOps, municipalities, nbs, services, situations } from './tables.js'

const NFSE = 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual'
const IBGE = 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios'
const ANEXO_B = `${NFSE}/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx`
const ANEXO_C = `${NFSE}/anexo-c-indop-ibscbs-snnfse-v1.01.xlsx`
const today = new Date().toISOString().slice(0, 10)
const RFB = `https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/dados-abertos/situacoes-tributarias/cbs-ibs?data=${today}`
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../src/data/code-tables')

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

const sheet = (sheets, prefix) => {
  const name = Object.keys(sheets).find((n) => n.startsWith(prefix))
  if (!name) throw new Error(`no sheet ${prefix} in ${Object.keys(sheets).join(', ')}`)
  return sheets[name]
}

function write(name, source, entries) {
  if (!entries.length) throw new Error(`${name}: nothing read from ${source}`)
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify({ source, retrieved: today, entries })}\n`)
  console.log(`${name}.json: ${entries.length} codes from ${source}`)
}

mkdirSync(OUT, { recursive: true })
write('municipalities', IBGE, municipalities(JSON.parse(await download(IBGE))))
const anexoB = readSheets(await download(ANEXO_B))
write('services', ANEXO_B, services(sheet(anexoB, 'LISTA.SERV')))
write('nbs', ANEXO_B, nbs(sheet(anexoB, 'LISTA.NBS')))
write('indop', ANEXO_C, indOps(Object.values(readSheets(await download(ANEXO_C)))[0]))
const rfb = JSON.parse(await download(RFB))
write('cst', RFB, situations(rfb))
write('cclasstrib', RFB, classTribs(rfb))
