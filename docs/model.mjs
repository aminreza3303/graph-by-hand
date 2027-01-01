function adjacency({ nodes, edges }) {
  const neighbors = Object.fromEntries(nodes.map(({ id }) => [id, []]))
  for (const [a,b,cost] of edges) {
    neighbors[a].push([b,cost])
    neighbors[b].push([a,cost])
  }
  return neighbors
}

// Each probability counts walks reaching that seed first, including at step zero.
// The missing probability belongs to walks that haven't reached any seed yet.
export function influence(graph, seeds, target, steps = 12) {
  const neighbors = adjacency(graph)
  if (!Number.isSafeInteger(steps) || steps < 0) {
    throw new RangeError('Steps must be a nonnegative integer')
  }
  if (typeof target !== 'string' || !Object.hasOwn(neighbors, target)) {
    throw new RangeError('Unknown target')
  }
  if (!seeds || typeof seeds !== 'object' || Array.isArray(seeds)) {
    throw new TypeError('Seeds must map node IDs to +1 or -1')
  }
  for (const [id, label] of Object.entries(seeds)) {
    if (!Object.hasOwn(neighbors, id) || (label !== 1 && label !== -1)) {
      throw new RangeError(`Invalid seed ${id}`)
    }
  }

  const ids = Object.keys(seeds)
  const hits = Object.fromEntries(ids.map(id => [id, id === target ? 1 : 0]))
  if (!ids.length || Object.hasOwn(hits, target)) return hits

  // Only unfinished walks move again. Each neighbor gets an equal share.
  let active = new Map([[target, 1]])
  for (let t = 0; t < steps && active.size; t++) {
    const next = new Map()
    for (const [id, probability] of active) {
      if (!neighbors[id].length) continue
      const share = probability / neighbors[id].length
      for (const [neighbor] of neighbors[id]) {
        if (Object.hasOwn(hits, neighbor)) hits[neighbor] += share
        else next.set(neighbor, (next.get(neighbor) ?? 0) + share)
      }
    }
    active = next
  }
  return hits
}

// Flipping a sign leaves the stopping points unchanged. Each affected walk
// loses its old vote and gains the opposite vote. Removing a seed is different.
export function flipScores(seeds, hits, score) {
  return Object.fromEntries(Object.entries(hits).map(([id, weight]) =>
    [id, score - 2 * seeds[id] * weight]))
}

// The teaching graph is small. Linear scans keep the tie rules visible.
export function solve({ nodes, edges, seeds, start, end }, steps) {
  const ids = nodes.map(n => n.id)
  const neighbors = adjacency({ nodes, edges })

  function route(weighted) {
    const queue = [{ id: start, path: [start], cost: 0 }]
    const visited = new Set()
    while (queue.length) {
      if (weighted) queue.sort((a,b) => a.cost - b.cost)
      const current = queue.shift()
      if (visited.has(current.id)) continue
      visited.add(current.id)
      if (current.id === end) return current
      for (const [next, weight] of neighbors[current.id]) {
        if (!visited.has(next)) queue.push({
          id: next, path: [...current.path, next], cost: current.cost + weight
        })
      }
    }
    return { path: [], cost: null }
  }

  const initial = Object.fromEntries(ids.map(id => [id, seeds[id] ?? 0]))
  const history = [initial]
  for (let t = 0; t < steps; t++) {
    const previous = history[t]
    const next = { ...initial }
    for (const id of ids) {
      if (id in seeds || neighbors[id].length === 0) continue
      const sum = neighbors[id].reduce((s,[j]) => s + previous[j], 0)
      next[id] = sum / neighbors[id].length
    }
    history.push(next)
  }
  const shortest = route(true), fewest = route(false)
  return { history, neighbors, path: shortest.path, cost: shortest.cost,
    hops: fewest.path, hopCost: fewest.cost, scores: history[steps] }
}
