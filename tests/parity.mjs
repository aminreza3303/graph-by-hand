import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { influence, solve } from '../docs/model.mjs'

const graph = JSON.parse(readFileSync('docs/graph.json'))
for (const steps of [0,1,2,12,40]) {
  const js = solve(graph, steps)
  const py = JSON.parse(execFileSync('python3', [
    '-m','graphlab','--json','--steps',String(steps),'--explain','G'
  ]))
  const weights = influence(graph, graph.seeds, 'G', steps)
  const { node, contributions, unreached, weights: expected } = py.explanation
  assert.equal(node, 'G')
  assert.deepEqual(Object.keys(weights).sort(), Object.keys(expected).sort())
  for (const [seed, weight] of Object.entries(weights)) {
    assert.ok(Math.abs(weight - expected[seed]) < 1e-12)
    assert.ok(Math.abs(weight * graph.seeds[seed] - contributions[seed]) < 1e-12)
  }
  const sum = values => Object.values(values).reduce((a,b) => a+b, 0)
  assert.ok(Math.abs(unreached + sum(weights) - 1) < 1e-12)
  assert.ok(Math.abs(sum(contributions) - js.scores.G) < 1e-12)
  for (const key of ['hops','path','cost']) assert.deepEqual(js[key], py[key])
  for (const [id,value] of Object.entries(py.scores)) assert.ok(Math.abs(js.scores[id]-value)<1e-12)
}
console.log('Five graph snapshots agree with Python.')
