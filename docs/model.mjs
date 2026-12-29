// The teaching graph is small. Linear scans keep the tie rules visible.
export function solve({ nodes, edges, seeds, start, end }, steps) {
  const ids = nodes.map(n => n.id)
  const neighbors = Object.fromEntries(ids.map(id => [id, []]))
  for (const [a,b,cost] of edges) {
    neighbors[a].push([b,cost])
    neighbors[b].push([a,cost])
  }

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
