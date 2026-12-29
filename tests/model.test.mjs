import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { solve } from '../docs/model.mjs'
import { experimentURL, readExperiment } from '../docs/share.mjs'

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

test('links reproduce settings for every mode without copying unrelated URL data', () => {
  const page = 'https://example.org/graph-by-hand/?source=private#unrelated'
  for (const [mode, steps, seeds] of [['learn', 0, {}], ['bfs', 12, { G: 1 }], ['cost', 40, { H: -1, A: 1 }]]) {
    const settings = { mode, steps, active: 'C', start: 'J', end: 'I', seeds }
    const url = new URL(experimentURL(page, { ...settings, other: 'private' }))
    assert.equal(url.pathname, '/graph-by-hand/')
    assert.equal(url.search, '')
    assert.doesNotMatch(url.hash, /private|unrelated/)
    assert.deepEqual(readExperiment(url.hash, graph), settings)
  }
})

test('the shared example fixes H without changing the reset state', () => {
  const hash = '#mode=learn&t=12&node=G&from=A&to=N&pos=A&neg=HN'
  const shared = readExperiment(hash, graph)
  const { scores } = solve({ ...graph, ...shared }, shared.steps)
  assert.equal(scores[shared.active].toFixed(3), '-0.186')
  shared.seeds.G = 1
  assert.deepEqual(readExperiment('', graph), {
    mode: 'learn', steps: 12, active: 'G', start: 'A', end: 'N', seeds: { A: 1, N: -1 }
  })
})

test('bad fields fall back independently and ambiguous labels are discarded together', () => {
  const defaults = readExperiment('', graph)
  for (const invalid of [
    'mode=constructor', 't=-1', 't=41', 't=1.5', 't=1&t=2', 't=',
    'node=Z', 'from=AB', 'to=%FF', 'pos=A', 'pos=B&neg=B', 'pos=CC&neg=',
    'pos=X&neg=B', 'pos=A&pos=B&neg=H'
  ]) {
    assert.deepEqual(readExperiment('#' + invalid, graph), defaults, invalid)
  }
  assert.deepEqual(readExperiment('#t=3&mode=bfs&node=Z', graph), { ...defaults, steps: 3, mode: 'bfs' })
})
