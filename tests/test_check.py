"""Unit tests for the output validation harness (pipeline.check)."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.check import _has_bad_float, run_checks


class CheckerTests(unittest.TestCase):
    def test_nan_detection(self):
        self.assertTrue(_has_bad_float([1.0, float("nan")]))
        self.assertTrue(_has_bad_float({"a": float("inf")}))
        self.assertFalse(_has_bad_float({"a": [1, 2.5, None, "ok"]}))

    def test_missing_directory_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            res = run_checks(Path(tmp))
            fails = [r for r in res if r[0] == "FAIL"]
            self.assertGreaterEqual(len(fails), 10)

    def test_synthetic_valid_artifacts_pass_core_invariants(self):
        # Verify checker rejects broken conservation while validating structure cleanly
        with tempfile.TemporaryDirectory() as tmp:
            td = Path(tmp)
            n = 10
            (td / "world.json").write_text(json.dumps({
                "grid": {"radius": 25.0, "cols": 5, "rows": 2},
                "owner": [0] * n,
                "inset": {"ten_dash": [[[110, 10], [112, 12]]]},
            }), encoding="utf-8")
            (td / "provinces.json").write_text(json.dumps({
                "provinces": [{"adcode": "110000", "short": "北京", "gdp_100m": 100.0, "p1_100m": 10.0, "p2_100m": 30.0, "p3_100m": 60.0, "pop_2020_worldpop": 1_000_000}]
            }), encoding="utf-8")
            (td / "cities.json").write_text(json.dumps({"cities": [{"prov_adcode": "110000", "gdp_100m": 100.0, "pop": 1000}]}), encoding="utf-8")
            (td / "counties.json").write_text(json.dumps({
                "count": 1,
                "fields": ["prov_adcode", "gdp_100m", "p1_100m", "p2_100m", "p3_100m"],
                "columns": {"prov_adcode": ["110000"], "gdp_100m": [100.0], "p1_100m": [10.0], "p2_100m": [30.0], "p3_100m": [60.0]},
            }), encoding="utf-8")
            (td / "lenses.json").write_text(json.dumps({"count": 26, "groups": [{"id": "g"}] * 7, "lenses": [{"id": "x", "values": [1] * n}] * 26}), encoding="utf-8")
            for fn in ("nation.json", "resources.json", "infrastructure.json", "wonders.json", "projects.json", "trade.json", "districts.json", "citizens.json", "sources.json"):
                (td / fn).write_text("{}", encoding="utf-8")
            res = run_checks(td)
            # world.land < 4500 & prov != 34 & cities < 330 & counties < 2500 should trigger exact FAILs
            tags = {r[1]: r[0] for r in res}
            self.assertEqual(tags["provinces"], "FAIL")
            self.assertEqual(tags["counties.count"], "FAIL")
            self.assertEqual(tags["cities.conservation"], "PASS")
            self.assertEqual(tags["counties.conservation"], "PASS")


if __name__ == "__main__":
    unittest.main()
