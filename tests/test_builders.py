"""Unit tests verifying pipeline builders & economic/demographic invariants."""

from __future__ import annotations

import unittest

from pipeline.build import BUILDERS
from pipeline.build._rasters import infer_county_kind, norm_prov_name, ras_balance
from pipeline.build.yields import YIELDS, compute_yields


class BuilderLogicTests(unittest.TestCase):
    def test_builder_dag_order(self):
        names = list(BUILDERS.keys())
        self.assertIn("world", names)
        self.assertIn("provinces", names)
        self.assertIn("cities", names)
        self.assertIn("counties", names)
        self.assertIn("lenses", names)
        self.assertLess(names.index("world"), names.index("provinces"))
        self.assertLess(names.index("provinces"), names.index("cities"))
        self.assertLess(names.index("cities"), names.index("counties"))
        self.assertEqual(names[-1], "catalog")

    def test_yield_computation_and_null_guard(self):
        self.assertEqual(len(YIELDS), 5)
        y_null = compute_yields(None, None, None, None)
        self.assertTrue(all(v is None for v in y_null.values()))
        y = compute_yields(1e11, 5e9, 4e10, 5.5e10, rd_100m=25.0, universities=4, scenic_5a=2, unesco=1)
        self.assertEqual(y["gold"], round(1e11))
        self.assertGreater(y["science"], 10.0)
        self.assertGreater(y["culture"], 100.0)

    def test_ras_conservation(self):
        row_t = [100.0, 200.0, 300.0]
        col_t = [60.0, 240.0, 300.0]
        prior = [[15.0, 40.0, 45.0], [25.0, 90.0, 85.0], [20.0, 110.0, 170.0]]
        mat = ras_balance(row_t, col_t, prior)
        for r, rt in enumerate(row_t):
            self.assertAlmostEqual(sum(mat[r]), rt, places=4)
        for c, ct in enumerate(col_t):
            self.assertAlmostEqual(sum(mat[r][c] for r in range(3)), ct, delta=0.05)

    def test_name_normalization(self):
        self.assertEqual(norm_prov_name("新疆维吾尔自治区"), "新疆")
        self.assertEqual(norm_prov_name("北京市"), "北京")
        self.assertEqual(infer_county_kind("昆山市"), "县级市")
        self.assertEqual(infer_county_kind("墨脱县"), "县")
        self.assertEqual(infer_county_kind("海淀区"), "市辖区")
        self.assertEqual(infer_county_kind("锡林浩特市"), "县级市")
        self.assertEqual(infer_county_kind("阿巴嘎旗"), "旗")


if __name__ == "__main__":
    unittest.main()
