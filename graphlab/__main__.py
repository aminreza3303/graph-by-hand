"""Run a graph experiment from a JSON document."""

import argparse
import json
from math import fsum
from pathlib import Path

from . import adjacency, bfs, dijkstra, influence, predict, propagate

DEFAULT_GRAPH = Path(__file__).resolve().parents[1] / "docs" / "graph.json"


def run(data: dict, steps: int, explain: str | None = None) -> dict:
    if not isinstance(data, dict) or not isinstance(data.get("nodes"), list):
        raise ValueError("Expected a graph object with a nodes array")
    if not isinstance(data.get("edges"), list):
        raise ValueError("Expected an edges array")
    if not all(isinstance(node, dict) and "id" in node for node in data["nodes"]):
        raise ValueError("Each node must have an id")
    graph = adjacency((node["id"] for node in data["nodes"]), data["edges"])
    start, end = data["start"], data["end"]
    path, cost = dijkstra(graph, start, end)
    result = {
        "scores": propagate(graph, data["seeds"], steps),
        "hops": bfs(graph, start, end),
        "path": path,
        "cost": cost,
    }
    if explain is not None:
        weights = influence(graph, data["seeds"], explain, steps)
        result["explanation"] = {
            "node": explain,
            "weights": weights,
            "unreached": max(0.0, 1 - fsum(weights.values())),
            "contributions": {s: w * data["seeds"][s] for s, w in weights.items()},
        }
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--graph", type=Path, default=DEFAULT_GRAPH, help="JSON graph file")
    parser.add_argument("--steps", type=int, default=12, help="Propagation rounds (default 12)")
    parser.add_argument("--explain", metavar="NODE", help="Break a score down by fixed label")
    parser.add_argument("--json", action="store_true", help="Print machine-readable results")
    args = parser.parse_args()
    try:
        result = run(json.loads(args.graph.read_text(encoding="utf-8")), args.steps, args.explain)
    except KeyError as error:
        parser.error(f"Missing graph field {error}")
    except (OSError, ValueError, OverflowError) as error:
        parser.error(str(error))

    if args.json:
        print(json.dumps(result, allow_nan=False))
        return

    if result["path"]:
        print("Fewest hops  ", " → ".join(result["hops"]))
        print("Lowest cost  ", " → ".join(result["path"]), f"(cost {result['cost']})")
    else:
        print("No path between the selected nodes.")
    print(f"\nScores after {args.steps} rounds")
    for node, score in result["scores"].items():
        label = {-1: "-1", 0: "abstain", 1: "+1"}[predict(score)]
        print(f"{node:<12} {score:+.6f}   {label}")

    if args.explain is not None:
        detail = result["explanation"]
        print(f"\nFirst label reached from {args.explain} within {args.steps} steps")
        for seed, weight in detail["weights"].items():
            part = detail["contributions"][seed]
            print(f"{seed:<12} {weight:7.2%}   {part:+.6f}")
        print(f"No label     {detail['unreached']:7.2%}")


if __name__ == "__main__":
    main()
