import unittest
from math import fsum

from graphlab import adjacency, influence, propagate


class InfluenceTests(unittest.TestCase):
    def setUp(self):
        self.graph = adjacency("ABCDEFG", [
            ("A", "B", 100), ("B", "C", 0), ("C", "D", 1), ("E", "F", 1)
        ])
        self.seeds = {"A": 1, "D": -1}

    def test_first_hits_accumulate_without_redistributing_unfinished_walks(self):
        # B → A and B → C are equally likely despite their different costs.
        for steps, expected in enumerate([
            {"A": 0.0, "D": 0.0},
            {"A": 0.5, "D": 0.0},
            {"A": 0.5, "D": 0.25},
            {"A": 0.625, "D": 0.25},
        ]):
            with self.subTest(steps=steps):
                self.assertEqual(influence(self.graph, self.seeds, "B", steps), expected)

    def test_seeds_absorb_arrivals_even_at_step_zero(self):
        for steps in (0, 12):
            self.assertEqual(influence(self.graph, self.seeds, "D", steps), {"A": 0.0, "D": 1.0})
        seeds = {"A": 1, "B": 1}
        self.assertEqual(influence(self.graph, seeds, "C", 2), {"A": 0.0, "B": 0.5})
        self.assertEqual(influence(self.graph, {"G": -1}, "G"), {"G": 1.0})

    def test_isolated_targets_disconnected_components_and_no_seeds(self):
        for target in ("G", "E"):
            self.assertEqual(influence(self.graph, self.seeds, target), {"A": 0.0, "D": 0.0})
        self.assertEqual(influence(self.graph, {}, "A"), {})

    def test_signed_sum_reproduces_propagation_for_every_target(self):
        graph = adjacency("ABCDEF", [
            ("A", "B", 1), ("B", "C", 8), ("C", "D", 2), ("D", "B", 7), ("C", "E", 4)
        ])
        seeds = {"A": 1, "D": -1, "E": 1}
        for steps in (0, 1, 2, 5, 12, 40):
            scores = propagate(graph, seeds, steps)
            for target in graph:
                with self.subTest(target=target, steps=steps):
                    hits = influence(graph, seeds, target, steps)
                    self.assertEqual(hits.keys(), seeds.keys())
                    self.assertTrue(all(0 <= p <= 1 for p in hits.values()))
                    self.assertLessEqual(fsum(hits.values()), 1 + 1e-12)
                    score = fsum(seeds[node] * p for node, p in hits.items())
                    self.assertAlmostEqual(score, scores[target], places=12)
        self.assertEqual(influence(graph, seeds, "B"), influence(graph, seeds, "B", 12))

    def test_invalid_inputs_are_rejected_before_early_returns(self):
        for target in ("Z", None, []):
            with self.subTest(target=target), self.assertRaises(ValueError):
                influence(self.graph, {}, target, 0)
        for seeds in ({"Z": 1}, {"A": True}, {"A": 0}, {"A": 0.5}, []):
            with self.subTest(seeds=seeds), self.assertRaises(ValueError):
                influence(self.graph, seeds, "A", 0)
        for steps in (-1, 1.5, True):
            with self.subTest(steps=steps), self.assertRaises(ValueError):
                influence(self.graph, self.seeds, "A", steps)
