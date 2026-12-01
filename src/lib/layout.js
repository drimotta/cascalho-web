// SPDX-License-Identifier: AGPL-3.0-only
// How the NFS-e form groups the DPS: the steps and sections of the
// government's own form (people, service, amounts), each holding parts of
// the DPS by path. Parts this list does not know, from a newer XSD say, are
// not left out: inside serv or valores they join the first section of that
// group, anything else a last section.

const STEPS = [
  { id: 'people', sections: [
    { id: 'general', paths: ['tpEmit', 'cMotivoEmisTI', 'chNFSeRej', 'finNFSe', 'subst'], always: true },
    { id: 'provider', paths: [], always: true },
    { id: 'taker', paths: [], always: true },
    { id: 'recipient', paths: ['indDest', 'dest'] },
    { id: 'intermediary', paths: ['interm'] }
  ] },
  { id: 'service', sections: [
    { id: 'service', paths: ['serv/locPrest', 'serv/cServ'], always: true },
    { id: 'foreign_trade', paths: ['serv/comExt'] },
    { id: 'work_event', paths: ['serv/obra', 'serv/atvEvento'] },
    { id: 'complementary', paths: ['serv/infoCompl'] }
  ] },
  { id: 'values', sections: [
    { id: 'values', paths: ['valores/vServPrest', 'valores/vDescCondIncond', 'valores/vDedRed', 'valores/vAjusteBC'], always: true },
    { id: 'taxes', paths: ['valores/trib'] },
    { id: 'ibscbs', paths: ['IBSCBS', 'valores/IBSCBS'] },
    { id: 'other', paths: [] }
  ] }
]

const named = (nodes, name) => nodes.find((n) => n.name === name)

// [{id, sections: [{id, entries: [{node, values, prefix}]}]}]: each entry is
// an element of the form tree with the values object of its group.
export function layout(tree, values) {
  const placed = new Set()
  const entry = (path) => {
    const parts = path.split('/')
    let nodes = tree
    let group = values
    let prefix = ''
    for (const part of parts.slice(0, -1)) {
      const parent = named(nodes, part)
      if (!parent || !(part in group)) return null
      nodes = parent.items
      group = group[part]
      prefix += `${part}/`
    }
    const node = named(nodes, parts.at(-1))
    if (!node) return null
    placed.add(path)
    return { node, values: group, prefix }
  }
  const steps = STEPS.map((step) => ({
    id: step.id,
    sections: step.sections.map((s) => ({ id: s.id, always: s.always, entries: s.paths.map(entry).filter(Boolean) }))
  }))

  // Whatever was not placed: the parts of a group that is split among
  // sections (serv, valores), and unknown top-level elements.
  const sections = steps.flatMap((s) => s.sections)
  const home = {} // a split group's name: the first section holding part of it
  for (const step of STEPS) {
    for (const s of step.sections) {
      for (const p of s.paths.filter((x) => x.includes('/'))) home[p.split('/')[0]] ??= sections.find((x) => x.id === s.id)
    }
  }
  const other = sections.find((s) => s.id === 'other')
  for (const node of tree) {
    if (node.name && placed.has(node.name)) continue
    if (node.name in home) {
      if (!(node.name in values)) continue
      for (const child of node.items) {
        if (!(child.name && placed.has(`${node.name}/${child.name}`))) {
          home[node.name].entries.push({ node: child, values: values[node.name], prefix: `${node.name}/` })
        }
      }
    } else {
      other.entries.push({ node, values, prefix: '' })
    }
  }

  for (const step of steps) step.sections = step.sections.filter((s) => s.always || s.entries.length)
  return steps
}
