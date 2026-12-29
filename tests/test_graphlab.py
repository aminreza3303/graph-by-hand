import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from graphlab import adjacency, bfs, dijkstra, predict, propagate


class RoutingTests(unittest.TestCase):
    def setUp(self):
        self.graph = adjacency("ABCD", [("A", "B", 10), ("B", "C", 2), ("C", "A", 1)])

    def test_cost_and_hop_count_can_disagree(self):
        self.assertEqual(bfs(self.graph, "A", "B"), ["A", "B"])
        self.assertEqual(dijkstra(self.graph, "A", "B"), (["A", "C", "B"], 3))
        self.assertEqual(dijkstra(self.graph, "B", "A"), (["B", "C", "A"], 3))

    def test_trivial_and_unreachable_paths(self):
        self.assertEqual(bfs(self.graph, "A", "D"), [])
        self.assertEqual(dijkstra(self.graph, "D", "A"), ([], None))
        self.assertEqual(bfs(self.graph, "D", "D"), ["D"])
        self.assertEqual(dijkstra(self.graph, "D", "D"), (["D"], 0))

    def test_equal_paths_keep_first_discovery_order(self):
        graph = adjacency("ABCD", [("A", "C", 0), ("A", "B", 0), ("C", "D", 1), ("B", "D", 1)])
        self.assertEqual(bfs(graph, "A", "D"), ["A", "C", "D"])
        self.assertEqual(dijkstra(graph, "A", "D"), (["A", "C", "D"], 1))

    def test_invalid_edges_and_nodes(self):
        for edge in [("A", "A", 1), ("A", "Z", 1), ("A", "B"), ("B", "A", 3)]:
            with self.subTest(edge=edge), self.assertRaises(ValueError):
                adjacency("AB", [("A", "B", 2), edge])
        for weight in [-1, True, float("nan"), float("inf"), "3"]:
            with self.subTest(weight=weight), self.assertRaises(ValueError):
                adjacency("AB", [("A", "B", weight)])
        with self.assertRaises(ValueError):
            adjacency("AA", [])
        for search in (bfs, dijkstra):
            with self.assertRaises(ValueError):
                search(self.graph, "A", "Q")


class PropagationTests(unittest.TestCase):
    def test_one_round_moves_information_one_edge(self):
        graph = adjacency("ABC", [("A", "B", 1), ("B", "C", 1)])
        self.assertEqual(propagate(graph, {"A": 1}, 0), {"A": 1, "B": 0, "C": 0})
        self.assertEqual(propagate(graph, {"A": 1}, 1), {"A": 1, "B": 0.5, "C": 0})
        self.assertEqual(propagate(graph, {"A": 1}, 2), {"A": 1, "B": 0.5, "C": 0.5})

    def test_clamped_seeds_and_equal_votes_despite_costs(self):
        graph = adjacency("ABCDEF", [("A", "B", 100), ("B", "C", 1), ("D", "E", 1)])
        scores = propagate(graph, {"A": 1, "C": -1})
        self.assertEqual(scores, {"A": 1, "B": 0, "C": -1, "D": 0, "E": 0, "F": 0})
        self.assertEqual([predict(x) for x in [-0.3, -1e-14, 0, 1e-14, 0.3]], [-1, 0, 0, 0, 1])

    def test_invalid_seed_and_step_inputs(self):
        graph = adjacency("AB", [])
        for seeds in [{"Z": 1}, {"A": True}, {"A": 0}, {"A": 0.5}, []]:
            with self.subTest(seeds=seeds), self.assertRaises(ValueError):
                propagate(graph, seeds)
        for steps in [-1, 1.5, True]:
            with self.subTest(steps=steps), self.assertRaises(ValueError):
                propagate(graph, {}, steps)


class CommandTests(unittest.TestCase):
    def test_custom_graph_and_steps(self):
        data = {
            "nodes": [{"id": name} for name in "ABC"],
            "edges": [["A", "B", 1]],
            "seeds": {"A": 1},
            "start": "A",
            "end": "C",
        }
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "graph.json"
            path.write_text(json.dumps(data), encoding="utf-8")
            command = [sys.executable, "-m", "graphlab", "--json", "--graph", str(path)]
            output = subprocess.check_output(command + ["--steps", "0"], text=True)
            self.assertEqual(json.loads(output), {
                "scores": {"A": 1, "B": 0, "C": 0}, "hops": [], "path": [], "cost": None
            })
            invalid = subprocess.run(command + ["--steps", "-1"], capture_output=True, text=True)
            self.assertEqual(invalid.returncode, 2)
            self.assertIn("nonnegative integer", invalid.stderr)
            self.assertNotIn("Traceback", invalid.stderr)


if __name__ == "__main__":
    unittest.main()
