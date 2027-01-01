import { flipScores, influence, solve } from './model.mjs?v=3'
import { experimentURL, readExperiment } from './share.mjs'

const el = id => document.getElementById(id)
const modes = {
  learn: ['How far can two labels travel?', 'Start with two known nodes. Let every other node learn from its neighbors.',
    'Each round averages the previous scores of adjacent nodes. Fixed labels stay put. A score near zero can mean weak signals or strong signals that cancel. It does not measure class probability.'],
  bfs: ['Is the shortest path the cheapest?', 'Breadth-first search visits nodes one layer at a time. Each edge counts as one hop.',
    'Edge numbers are travel costs. BFS ignores them. Try Dijkstra with the same endpoints to see the price of choosing fewer hops.'],
  cost: ['What does a detour save?', 'Dijkstra’s algorithm expands the lowest-cost route discovered so far.',
    'Edge numbers are travel costs. This example uses positive costs. BFS minimizes hops, while Dijkstra minimizes the sum of edge costs.']
}
let graph, original, mode, active
let revision = 0
const fixed = n => Math.abs(n) <= 1e-12 ? '0.000' : (n > 0 ? '+' : '') + n.toFixed(3)
const ink = '#132b42', blue = '#1458d9', rust = '#bb461b'

function showInfluence(t, score) {
  const weights = influence(graph, graph.seeds, active, t)
  const shares = el('shares'), key = el('weights')
  shares.replaceChildren()
  key.replaceChildren()
  el('breakdown').textContent = 'Where does ' + active + '’s score come from?'

  function part(label, value, style) {
    const bar = document.createElement('span')
    bar.style.width = value * 100 + '%'
    bar.className = style
    shares.append(bar)
    const item = document.createElement('span')
    item.textContent = label + ' ' + (value * 100).toFixed(1) + '%'
    item.className = style
    key.append(item)
  }

  const flips = el('flips')
  const predictions = flipScores(graph.seeds, weights, score)
  flips.replaceChildren()
  el('flip-title').textContent = Object.keys(weights).length
    ? 'Flip one fixed label to see ' + active + '’s new score'
    : 'Set a fixed label to try a sign flip.'

  let positive = 0, negative = 0
  for (const id of Object.keys(weights).sort()) {
    const pos = graph.seeds[id] > 0
    if (pos) positive += weights[id]
    else negative += weights[id]
    part(id + (pos ? ' (+)' : ' (−)'), weights[id], pos ? 'positive' : 'negative')

    const button = document.createElement('button')
    button.textContent = 'Flip ' + id + ' to ' + (pos ? '−1' : '+1') + ' · ' + active + ' ' + fixed(predictions[id])
    button.onclick = () => {
      const index = [...flips.children].indexOf(button)
      graph.seeds[id] *= -1
      render()
      flips.children[index].focus({ preventScroll: true })
    }
    flips.append(button)
  }
  part('No label', Math.max(0, 1 - positive - negative), 'neutral')
  el('walk').textContent = active in graph.seeds
    ? 'A walk starting on a fixed label stops immediately.'
    : positive + negative === 0
      ? 'No walk from ' + active + ' reaches a fixed label within ' + t + (t === 1 ? ' step.' : ' steps.')
      : 'First label reached within ' + t + (t === 1 ? ' step. ' : ' steps. ') +
        'Positive minus negative gives ' + positive.toFixed(5) + ' − ' + negative.toFixed(5) + ' ≈ ' + fixed(score) + '.'
}

function render() {
  revision++
  el('copy-status').textContent = ''
  el('manual-link').hidden = true
  const learning = mode === 'learn'
  const t = Number(el('step').value)
  const result = solve(graph, t)
  const { scores, history, neighbors, hops, path, cost, hopCost } = result
  const route = mode === 'cost' ? path : hops
  const nodes = Object.fromEntries(graph.nodes.map(n => [n.id, n]))
  const [heading, intro, note] = modes[mode]
  document.querySelector('h1').textContent = heading
  el('intro').textContent = intro
  el('note').textContent = note
  el('learning').hidden = !learning
  el('influence').hidden = !learning
  if (learning) showInfluence(t, scores[active])
  el('routing').hidden = learning
  for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-pressed', b.dataset.mode === mode)
  let lines = '', circles = ''
  for (const [a,b,w] of graph.edges) {
    const p = nodes[a], q = nodes[b]
    const onPath = !learning && route.some((v,i) =>
      (v === a && route[i+1] === b) || (v === b && route[i+1] === a))
    const near = learning && (active === a || active === b)
    lines += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"
      stroke="${onPath ? blue : near ? ink : '#a9b6c4'}" stroke-width="${onPath ? 6 : near ? 3 : 2}"/>`
    if (!learning) {
      const x = (p.x+q.x)/2, y = (p.y+q.y)/2
      lines += `<circle cx="${x}" cy="${y}" r="13" fill="white"/><text x="${x}" y="${y}" fill="${onPath ? blue : ink}">${w}</text>`
    }
  }
  for (const {id,x,y} of graph.nodes) {
    const s = scores[id], strength = Math.abs(s)
    const color = learning ? (s > 0 ? blue : rust) : blue
    const fill = learning ? Math.sqrt(strength) : Number(route.includes(id))
    const pinned = learning ? id in graph.seeds : id === graph.start || id === graph.end
    const selected = learning && active === id
    circles += `<g transform="translate(${x} ${y})" data-id="${id}" role="button" tabindex="0"
      aria-label="${learning ? id+' score '+fixed(s) : 'Set destination '+id}">
      <circle r="26" fill="white" stroke="${pinned || selected ? ink : 'none'}" stroke-width="2" stroke-dasharray="${selected ? '4 3' : 'none'}"/>
      <circle class="face" r="21" fill="${color}" fill-opacity="${fill}" stroke="${fill < .02 ? '#8192a3' : color}" stroke-width="1.7"/>
      <text y="1" fill="${fill > .68 ? 'white' : ink}">${id}</text></g>`
  }
  el('map').innerHTML = lines + circles
  el('legend').innerHTML = learning
    ? '<span>● Positive</span><span>◎ Fixed label</span><span>● Negative</span>'
    : '<span>● Route</span> Select a node to change destination'
  el('t').textContent = t
  el('next').disabled = t >= 40
  el('node').textContent = 'Node ' + active
  el('score').textContent = fixed(scores[active])
  el('seed').value = graph.seeds[active] ?? 0
  const inputs = neighbors[active].map(([v]) => v)
  el('math').textContent = active in graph.seeds ? 'This label is fixed. It sends a signal but never changes.'
    : t === 0 ? 'Unlabeled nodes start at zero. Step forward to receive the first signal.'
    : `Average of ${inputs.join(', ')} at round ${t-1}. Their scores were ${inputs.map(v => fixed(history[t-1][v])).join(', ')}.`
  el('from').value = graph.start
  el('to').value = graph.end
  el('distance').textContent = `${route.length-1} hops · cost ${mode === 'cost' ? cost : hopCost}`
  el('route').textContent = route.join(' → ')
  el('compare').textContent = `BFS costs ${hopCost}. Dijkstra costs ${cost}. The difference is ${hopCost-cost}.`
}

function restore(hash) {
  const settings = readExperiment(hash, original)
  mode = settings.mode
  active = settings.active
  el('step').value = settings.steps
  graph = { ...original, seeds: settings.seeds, start: settings.start, end: settings.end }
  render()
}

async function copyLink() {
  const request = ++revision
  const url = experimentURL(location.href, { ...graph, mode, active, steps: Number(el('step').value) })
  el('manual-link').hidden = true
  el('copy-status').textContent = ''
  try {
    await navigator.clipboard.writeText(url)
    if (request === revision) el('copy-status').textContent = 'Link copied.'
  } catch {
    // The experiment might have changed while the permission prompt was open.
    if (request !== revision) return
    const input = el('manual-link')
    input.value = url
    input.hidden = false
    input.focus()
    input.select()
    el('copy-status').textContent = 'Copy the selected link manually.'
  }
}

function choose(event) {
  const id = event.target.closest('[data-id]')?.dataset.id
  if (!id) return
  if (mode === 'learn') active = id
  else graph.end = id
  render()
  if (event.type === 'keydown') document.querySelector('[data-id="'+id+'"]').focus()
}
try {
  original = await (await fetch('graph.json')).json()
  for (const { id } of original.nodes) {
    for (const menu of ['from','to']) el(menu).add(new Option(id,id))
  }
  for (const b of document.querySelectorAll('nav button')) b.onclick = () => {
    mode = b.dataset.mode
    render()
  }
  el('map').onclick = choose
  el('map').onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e) }
  }
  el('seed').onchange = e => {
    if (+e.target.value) graph.seeds[active] = +e.target.value
    else delete graph.seeds[active]
    render()
  }
  el('from').onchange = e => { graph.start = e.target.value; render() }
  el('to').onchange = e => { graph.end = e.target.value; render() }
  el('step').oninput = render
  el('next').onclick = () => { el('step').stepUp(); render() }
  el('zero').onclick = () => { el('step').value = 0; render() }
  el('copy').onclick = copyLink
  el('reset').onclick = () => {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    restore('')
  }
  window.addEventListener('hashchange', () => restore(location.hash))
  restore(location.hash)
  el('lab').hidden = false
} catch (error) {
  el('error').textContent = 'Cannot load the graph. Serve the docs directory over HTTP and reload.'
  el('error').hidden = false
  console.error(error)
}
