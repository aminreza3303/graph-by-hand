// The teaching graph uses single-letter IDs. Keep both seed lists explicit
// so an experiment with no fixed labels can be shared too.
export function experimentURL(page, { mode, steps, active, start, end, seeds }) {
  const url = new URL(page)
  url.username = url.password = url.search = ''
  const labels = sign => Object.keys(seeds).filter(id => seeds[id] === sign).sort().join('')
  url.hash = new URLSearchParams({
    mode, t: steps, node: active, from: start, to: end, pos: labels(1), neg: labels(-1)
  })
  return url.href
}

export function readExperiment(hash, original) {
  const params = new URLSearchParams(hash.slice(1))
  const ids = new Set(original.nodes.map(node => node.id))
  const one = key => params.getAll(key).length === 1 ? params.get(key) : null
  const node = (key, fallback) => ids.has(one(key)) ? one(key) : fallback
  const mode = one('mode')
  const t = one('t')
  const positive = one('pos')
  const negative = one('neg')
  let seeds = { ...original.seeds }
  // Reject ambiguous or incomplete label sets as a unit.
  if (positive !== null && negative !== null) {
    const labels = [...positive, ...negative]
    if (new Set(labels).size === labels.length && labels.every(id => ids.has(id))) {
      seeds = Object.fromEntries(labels.map(id => [id, positive.includes(id) ? 1 : -1]))
    }
  }
  return {
    mode: ['learn', 'bfs', 'cost'].includes(mode) ? mode : 'learn',
    steps: /^(0|[1-9][0-9]?)$/.test(t) && Number(t) <= 40 ? Number(t) : 12,
    active: node('node', 'G'),
    start: node('from', original.start),
    end: node('to', original.end),
    seeds
  }
}
