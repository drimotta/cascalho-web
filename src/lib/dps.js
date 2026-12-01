// SPDX-License-Identifier: AGPL-3.0-only
// The DPS form, read from libnfse's layout (GET /api/dps_schema). An element
// is {name, min, max, type, items}; a choice is {choice: [elements],
// optional}. The form's values mirror the DPS content the server takes:
// an object per group, a string per field, a list for a repeated field.

export const isChoice = (node) => Array.isArray(node.choice)
const isLeaf = (node) => node.items.length === 0
export const isRepeated = (node) => node.max > 1

// infDPS without what libnfse generates and what the server fills in
// ("valores/vServPrest/vServ" is a path).
export function formTree(schema) {
  const skipped = new Set([...schema.generated, ...schema.filled])
  const prune = (nodes, prefix) =>
    nodes.flatMap((node) => {
      if (isChoice(node)) return [{ ...node, choice: prune(node.choice, prefix) }]
      const path = prefix + node.name
      if (skipped.has(path)) return []
      return [{ ...node, items: prune(node.items, `${path}/`) }]
    })
  return prune(schema.infDPS.items, '')
}

// A field that can only have one code starts with it.
const emptyLeaf = (node) => (node.codes?.length === 1 ? node.codes[0].code : '')
const emptyOne = (node) => (isLeaf(node) ? emptyLeaf(node) : initialValues(node.items))
const emptyOf = (node) => (isRepeated(node) ? [emptyOne(node)] : emptyOne(node))

// One more of a repeated field or group.
export function addRepeat(node, values) {
  values[node.name].push(emptyOne(node))
}

// Every required field empty; the first element of a required choice.
export function initialValues(nodes) {
  const values = {}
  for (const node of nodes) {
    if (isChoice(node)) {
      if (!node.optional && node.choice.length) values[node.choice[0].name] = emptyOf(node.choice[0])
    } else if (node.min > 0) {
      values[node.name] = emptyOf(node)
    }
  }
  return values
}

export const chosen = (node, values) => node.choice.find((c) => c.name in values)?.name ?? ''

export function choose(node, values, name) {
  for (const c of node.choice) delete values[c.name]
  const picked = node.choice.find((c) => c.name === name)
  if (picked) values[picked.name] = emptyOf(picked)
}

export function setIncluded(node, values, included) {
  if (included) values[node.name] = emptyOf(node)
  else delete values[node.name]
}

// The content to send: trimmed, with nothing left empty.
export function contentOf(values) {
  const clean = (value) => {
    if (typeof value === 'string') return value.trim() || undefined
    if (Array.isArray(value)) {
      const list = value.map(clean).filter((v) => v !== undefined)
      return list.length ? list : undefined
    }
    const object = {}
    for (const [key, v] of Object.entries(value ?? {})) {
      const c = clean(v)
      if (c !== undefined) object[key] = c
    }
    return Object.keys(object).length ? object : undefined
  }
  return clean(values) ?? {}
}

// The form's values for a DPS content read elsewhere (an imported NFS-e):
// what the form starts with, overlaid with the content's fields, its choice
// members and its repeats as lists. Fields the form does not ask are left
// out.
export function valuesFrom(nodes, content) {
  const values = initialValues(nodes)
  const given = content ?? {}
  for (const node of nodes) {
    if (isChoice(node)) {
      const picked = node.choice.find((c) => c.name in given)
      if (!picked) continue
      for (const c of node.choice) delete values[c.name]
      values[picked.name] = fromContent(picked, given[picked.name])
    } else if (node.name in given) {
      values[node.name] = fromContent(node, given[node.name])
    }
  }
  return values
}

const fromOne = (node, value) => (isLeaf(node) ? String(value ?? '') : valuesFrom(node.items, value))
const fromContent = (node, value) => (isRepeated(node) ? [value].flat().map((v) => fromOne(node, v)) : fromOne(node, value))
