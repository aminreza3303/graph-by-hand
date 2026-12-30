"""Three questions for one graph. All algorithms take the output of adjacency()."""

from collections import deque
from collections.abc import Iterable, Mapping
from heapq import heappop, heappush
from itertools import count
from math import fsum, isfinite

Graph = dict[str, dict[str, float]]


def adjacency(node_ids: Iterable[str], edges: Iterable) -> Graph:
    """Build a simple undirected graph, including nodes with no neighbors."""
    graph: Graph = {}
    for name in node_ids:
        if not isinstance(name, str) or not name.strip() or name in graph:
            raise ValueError(f"Expected a unique nonempty node ID, got {name!r}")
        graph[name] = {}

    for edge in edges:
        if not isinstance(edge, (list, tuple)) or len(edge) != 3:
            raise ValueError(f"Expected an edge [source, target, cost], got {edge!r}")
        a, b, cost = edge
        _check_nodes(graph, a, b)
        if a == b or b in graph[a]:
            raise ValueError(f"Self-loop or repeated edge between {a} and {b}")
        if type(cost) not in (int, float) or not isfinite(cost) or cost < 0:
            raise ValueError(f"Expected a finite nonnegative edge cost, got {cost!r}")
        graph[a][b] = graph[b][a] = cost
    return graph


def _check_nodes(graph: Graph, *names: str) -> None:
    for name in names:
        if not isinstance(name, str) or name not in graph:
            raise ValueError(f"Unknown node {name!r}")


def _path(parent: dict[str, str | None], end: str) -> list[str]:
    route = []
    node = end
    while node is not None:
        route.append(node)
        node = parent[node]
    return route[::-1]


def bfs(graph: Graph, start: str, end: str) -> list[str]:
    """Find a path with the fewest edges. An empty path means unreachable."""
    _check_nodes(graph, start, end)
    parent = {start: None}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        if node == end:
            return _path(parent, end)
        for neighbor in graph[node]:
            # The first visit to a node already uses the fewest hops.
            if neighbor not in parent:
                parent[neighbor] = node
                queue.append(neighbor)
    return []


def dijkstra(graph: Graph, start: str, end: str) -> tuple[list[str], float | None]:
    """Find a minimum-cost path. Equal costs keep the first route found."""
    _check_nodes(graph, start, end)
    parent = {start: None}
    distance = {start: 0}
    order = count()  # Break ties by discovery order, independent of node names.
    queue = [(0, next(order), start)]
    while queue:
        cost, _, node = heappop(queue)
        if cost > distance[node]:
            continue  # A cheaper route reached this node after we queued it.
        if node == end:
            return _path(parent, end), cost
        for neighbor, weight in graph[node].items():
            candidate = cost + weight
            if not isfinite(candidate):
                raise ValueError("Path cost exceeds the numeric range")
            if neighbor not in distance or candidate < distance[neighbor]:
                distance[neighbor] = candidate
                parent[neighbor] = node
                heappush(queue, (candidate, next(order), neighbor))
    return [], None


def _check_propagation(graph: Graph, seeds: Mapping[str, int], steps: int) -> None:
    if type(steps) is not int or steps < 0:
        raise ValueError("Steps must be a nonnegative integer")
    if not isinstance(seeds, Mapping):
        raise ValueError("Seeds must map node IDs to +1 or -1")
    for node, label in seeds.items():
        _check_nodes(graph, node)
        if type(label) not in (int, float) or label not in (-1, 1):
            raise ValueError(f"Expected +1 or -1 for seed {node!r}")


def propagate(graph: Graph, seeds: Mapping[str, int], steps: int = 12) -> dict[str, float]:
    """Average neighboring scores in synchronous rounds, keeping seed labels fixed.

    Edge costs describe travel, so every neighbor gets an equal vote. Isolated
    unlabelled nodes and components without a seed keep their initial zero.
    """
    _check_propagation(graph, seeds, steps)
    scores = {node: float(seeds.get(node, 0)) for node in graph}
    for _ in range(steps):
        # Read only from the previous round so node order cannot leak information.
        updated = scores.copy()
        for node, neighbors in graph.items():
            if node not in seeds and neighbors:
                updated[node] = fsum(scores[n] for n in neighbors) / len(neighbors)
        scores = updated
    return scores


def influence(
    graph: Graph, seeds: Mapping[str, int], target: str, steps: int = 12
) -> dict[str, float]:
    """Return each seed's probability of being reached first within steps.

    A walk starts at target, chooses neighbors uniformly and stops at its first
    seed, including at step zero. Any missing probability is the chance of
    reaching no seed in time. Weighting each probability by its seed label
    and summing gives propagate(graph, seeds, steps)[target].
    """
    _check_propagation(graph, seeds, steps)
    _check_nodes(graph, target)
    hits = dict.fromkeys(seeds, 0.0)
    if target in seeds:
        hits[target] = 1.0
        return hits
    if not seeds:
        return hits

    # Only walks that have yet to reach a seed can move in the next round.
    active = {target: 1.0}
    for _ in range(steps):
        following: dict[str, float] = {}
        for node, probability in active.items():
            neighbors = graph[node]
            if not neighbors:
                continue
            share = probability / len(neighbors)
            for neighbor in neighbors:
                if neighbor in seeds:
                    hits[neighbor] += share
                else:
                    following[neighbor] = following.get(neighbor, 0.0) + share
        if not following:
            break
        active = following
    return hits


def predict(score: float) -> int:
    """Return a class label or abstain (0) for numerical ties."""
    if abs(score) <= 1e-12:
        return 0
    return 1 if score > 0 else -1
