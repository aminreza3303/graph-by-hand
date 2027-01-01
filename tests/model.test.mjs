import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { flipScores, influence, solve } from '../docs/model.mjs'
import { experimentURL, readExperiment } from '../docs/share.mjs'

const graph = JSON.parse(readFileSync(new URL('../docs/graph.json', import.meta.url)))

const line = {
  nodes: [...'ABCDEFG'].map(id => ({ id })),
  edges: [['A', 'B', 100], ['B', 'C', 0], ['C', 'D', 1], ['E', 'F', 1]]
}

test('first hits accumulate without weighting by travel cost or redistributing unfinished walks', () => {
  const seeds = { A: 1, D: -1 }
  assert.deepEqual(influence(line, seeds, 'B', 0), { A: 0, D: 0 })
  assert.deepEqual(influence(line, seeds, 'B', 1), { A: 0.5, D: 0 })
  assert.deepEqual(influence(line, seeds, 'B', 2), { A: 0.5, D: 0.25 })
  assert.deepEqual(influence(line, seeds, 'B', 3), { A: 0.625, D: 0.25 })
})

test('walks stop at the first seed, including when starting on one', () => {
  const seeds = { A: 1, B: 1 }
  assert.deepEqual(influence(line, seeds, 'B', 0), { A: 0, B: 1 })
  assert.deepEqual(influence(line, seeds, 'B'), { A: 0, B: 1 })
  assert.deepEqual(influence(line, seeds, 'C', 2), { A: 0, B: 0.5 })
  assert.deepEqual(influence(line, { G: -1 }, 'G'), { G: 1 })
})

test('isolated targets, disconnected seeds and empty seed sets produce no hits', () => {
  const seeds = { A: 1, D: -1 }
  assert.deepEqual(influence(line, seeds, 'G'), { A: 0, D: 0 })
  assert.deepEqual(influence(line, seeds, 'E'), { A: 0, D: 0 })
  assert.deepEqual(influence(line, {}, 'A'), {})
})

test('signed hit probabilities reproduce every target score across propagation rounds', () => {
  const seeds = { ...graph.seeds, H: -1 }
  const { history } = solve({ ...graph, seeds }, 40)
  assert.deepEqual(influence(graph, seeds, 'G'), influence(graph, seeds, 'G', 12))
  for (const steps of [0, 1, 2, 5, 12, 40]) {
    for (const { id } of graph.nodes) {
      const hits = influence(graph, seeds, id, steps)
      assert.deepEqual(Object.keys(hits), Object.keys(seeds))
      assert.ok(Object.values(hits).every(p => p >= 0 && p <= 1))
      assert.ok(Object.values(hits).reduce((sum, p) => sum + p, 0) <= 1 + 1e-12)
      const score = Object.entries(hits).reduce((sum, [node, p]) => sum + seeds[node] * p, 0)
      assert.ok(Math.abs(score - history[steps][id]) < 1e-12, `${id} after ${steps} rounds`)
    }
  }
})

test('invalid targets, labels and steps are rejected before early returns', () => {
  assert.throws(() => influence(line, {}, 'Z', 0), RangeError)
  assert.throws(() => influence(line, [], 'A', 0), TypeError)
  for (const seeds of [{ Z: 1 }, { A: true }, { A: 0 }, { A: 0.5 }]) {
    assert.throws(() => influence(line, seeds, 'A', 0), RangeError)
  }
  for (const steps of [-1, 1.5, true]) {
    assert.throws(() => influence(line, { A: 1 }, 'A', steps), RangeError)
  }
})

test('every sign-flip preview matches replay, including fixed targets and zero hits', () => {
  const seeds = { ...graph.seeds, H: -1 }
  const { history } = solve({ ...graph, seeds }, 40)
  const replay = Object.fromEntries(Object.entries(seeds).map(([id, sign]) =>
    [id, solve({ ...graph, seeds: { ...seeds, [id]: -sign } }, 40).history]))
  for (const { id } of graph.nodes) {
    for (const t of [0, 1, 2, 12, 40]) {
      const hits = influence(graph, seeds, id, t)
      const previews = flipScores(seeds, hits, history[t][id])
      for (const seed of Object.keys(seeds)) {
        assert.ok(Math.abs(previews[seed] - replay[seed][t][id]) < 1e-12,
          `flip ${seed} for ${id} at round ${t}`)
      }
    }
  }
  assert.deepEqual(flipScores({}, {}, 0), {})
  assert.deepEqual(seeds, { A: 1, N: -1, H: -1 })
})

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
