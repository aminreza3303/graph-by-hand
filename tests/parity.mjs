import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { solve } from '../docs/model.mjs'

const graph = JSON.parse(readFileSync('docs/graph.json'))
for (const steps of [0,1,2,12,40]) {
  const js = solve(graph, steps)
  const py = JSON.parse(execFileSync('python3', ['-m','graphlab','--json','--steps',String(steps)]))
  for (const key of ['hops','path','cost']) assert.deepEqual(js[key], py[key])
  for (const [id,value] of Object.entries(py.scores)) assert.ok(Math.abs(js.scores[id]-value)<1e-12)
}
console.log('Five graph snapshots agree with Python.')
