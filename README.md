# Graph by Hand

Can a label change a prediction two edges away? Try it on a 14-node network, then trace the computation in plain Python.

[Open the graph](https://aminreza3303.github.io/graph-by-hand/) · [Read the algorithms](graphlab/__init__.py) · [See the tests](tests/test_graphlab.py)

[![Interactive graph with node G selected and five neighboring scores](preview.png)](https://aminreza3303.github.io/graph-by-hand/)

## Add a label two hops away

1. At round 12, node G scores **+0.087**. A and N are the only labeled nodes.
2. Select H and set its label to **Fixed negative**. Select G again. Its score is now **−0.186**.
3. Return to round zero. Advance twice and watch H influence G through E and J.

[Open round 12 with H fixed negative](https://aminreza3303.github.io/graph-by-hand/#mode=learn&t=12&node=G&from=A&to=N&pos=A&neg=HN). Use **Copy link** to share your own experiment.

This is semi-supervised learning. Labeled nodes keep their scores of +1 or −1. Everyone else starts at zero. In each round, each unlabeled node averages its neighbors’ **previous** scores. Updating in place would make the result depend on traversal order.

The sign gives a predicted class. The Python classifier abstains within 1e-12 of zero. An isolated unlabeled node stays at zero. The scores measure agreement under an assumption that neighbors tend to share labels. They are not calibrated probabilities. No ground truth is supplied for the unlabeled nodes.

## Two ways to get zero

Start a random walk at G. Pick a neighbor uniformly at each step and stop when you reach a fixed label. After one step, these two graphs give G the same score.

| Fixed labels | First hit positive | First hit negative | No hit | Score |
| --- | ---: | ---: | ---: | ---: |
| [A+ and N−](https://aminreza3303.github.io/graph-by-hand/#mode=learn&t=1&node=G&pos=A&neg=N) | 0% | 0% | 100% | 0 |
| [C+ and E−](https://aminreza3303.github.io/graph-by-hand/#mode=learn&t=1&node=G&pos=C&neg=E) | 20% | 20% | 60% | 0 |

Neither A nor N touches G. In the second experiment, C and E each get one of G’s five votes and cancel each other out.

The bar below the graph splits the score by first hit. A walk earns +1 or −1 on hitting a label and 0 if it runs out of steps. Averaging over the first move gives exactly the neighbor update above. The implementation splits probability mass across edges each round, so rerunning an experiment produces the same result.

Try `python3 -m graphlab --steps 12 --explain G`. On the original graph, the contributions from A and N are +0.407744 and −0.320399. About 27.19% of walks still have no hit. Add `--json` to get the weights and signed contributions separately.

## Flip a sign without rerunning the graph

At round 12, G scores **+0.087**. The buttons below the first-hit bar preview each possible sign flip. Choose **Flip A to −1** to see G fall to **−0.728**. Choose A again to undo it.

A walk that reaches A first switches its vote from +1 to −1. The other walks keep their votes. A accounts for 0.407744 of the walks, so the new score is about 0.087345 − 2 × 0.407744 = −0.728143. The preview reuses the first-hit weights. Clicking the button recomputes the graph so you can check the prediction.

This shortcut assumes the same nodes stay fixed. Adding or removing a label can change which node a walk hits first.

## Two different ways to cross the same graph

| Algorithm | Route from A to N | Hops | Cost |
| --- | --- | ---: | ---: |
| Breadth-first search | A → C → G → K → N | 4 | 28 |
| Dijkstra | A → D → E → H → J → L → N | 6 | 8 |

Travel cost matters for Dijkstra. BFS treats each edge as one hop. Label propagation gives every neighbor one vote because an expensive route need not mean a stronger relationship.

## Run it

Python 3.10+ and its standard library are enough for the algorithms.

```sh
git clone https://github.com/aminreza3303/graph-by-hand.git
cd graph-by-hand
python3 -m graphlab --steps 12
python3 -m graphlab --graph docs/graph.json --steps 2 --json
python3 -m unittest discover -s tests
```

A smaller example you can work out on paper:

```python
from graphlab import adjacency, propagate, predict

g = adjacency(["a", "b", "c"], [("a", "b", 3), ("b", "c", 1)])
scores = propagate(g, {"a": 1, "c": -1}, steps=1)
assert predict(scores["b"]) == 0
```

For a custom CLI graph, copy [graph.json](docs/graph.json). Provide unique node IDs, undirected edges as `[source, target, cost]`, a seed map, start and end IDs. Costs must be finite and nonnegative. The CLI ignores the x and y coordinates. Self-loops and repeated edges are rejected.

## Implementation notes

Python uses a deque for BFS and a heap for Dijkstra. With V vertices and E edges, BFS takes O(V + E) time, Dijkstra takes O((V + E) log V), and each label round takes O(V + E). The browser uses a simpler sorted queue on the fixed teaching graph.

Serve the browser version with `python3 -m http.server 8080 --directory docs --bind 127.0.0.1`. Open [localhost](http://127.0.0.1:8080/). With Node.js 20+, run `node tests/parity.mjs` to compare the browser and Python results at five different rounds. Run `node --test tests/model.test.mjs` to reproduce the two-hop sign change and check which results depend on edge costs.

[Test runs](https://github.com/aminreza3303/graph-by-hand/actions/workflows/ci.yml) · [MIT license](LICENSE)
