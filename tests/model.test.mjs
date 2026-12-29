import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { solve } from '../docs/model.mjs'

const graph = JSON.parse(readFileSync(new URL('../docs/graph.json', import.meta.url)))

test('fixing H first affects G two rounds later and reverses its prediction', () => {
  const baseline = solve(graph, 12)
  const fixed = solve({ ...graph, seeds: { ...graph.seeds, H: -1 } }, 12)
  assert.equal(fixed.history[1].G, baseline.history[1].G)
  // H reaches G through E and J. Each gets -1/4 and G averages five votes.
  const change = fixed.history[2].G - baseline.history[2].G
  assert.ok(Math.abs(change + 0.1) < 1e-12)
  assert.equal(baseline.scores.G.toFixed(3), '0.087')
  assert.equal(fixed.scores.G.toFixed(3), '-0.186')
})

test('changing travel costs changes the cheapest path but preserves every label round', () => {
  const original = solve(graph, 12)
  const edges = graph.edges.map(([a, b]) => [a, b, 1])
  const uniform = solve({ ...graph, edges }, 12)
  assert.deepEqual(uniform.history, original.history)
  assert.deepEqual(uniform.hops, original.hops)
  assert.deepEqual(uniform.path, original.hops)
  assert.equal(uniform.cost, 4)
  assert.equal(original.hopCost, 28)
  assert.equal(original.cost, 8)
})
