import unittest

import analyze_ledger
import model


class RingRetentionTests(unittest.TestCase):
    def test_control_traces_expire_and_record_identity(self):
        result = model.simulate("short", "control", steps=64)
        first = result["traces"][0]
        self.assertEqual(first["origin_event"], 1)
        self.assertEqual(first["birth_frame"], 32)
        self.assertEqual(first["death_frame"], 40)
        self.assertFalse(any(t["id"] == first["id"] for t in result["samples"][40]["traces"]))
        self.assertEqual(result["events"][0]["reinforced"], [])
        stopped = model.simulate("short", "control", steps=40)["traces"][0]
        self.assertEqual(first["material_angle"], stopped["material_angle"])

    def test_control_retention_is_exact_at_integral_timesteps(self):
        for retention, lifetime_steps in (("short", 8), ("medium", 28), ("long", 120)):
            with self.subTest(retention=retention):
                result = model.simulate(retention, "control", steps=32 + lifetime_steps)
                self.assertEqual(result["traces"][0]["death_frame"], 32 + lifetime_steps)

    def test_material_and_world_positions_are_distinct(self):
        result = model.simulate("medium", "control", steps=34)
        birth = result["samples"][32]["traces"][0]
        later = result["samples"][34]["traces"][0]
        self.assertAlmostEqual(birth["world_angle"], 0)
        self.assertNotAlmostEqual(later["world_angle"], later["material_angle"])
        self.assertAlmostEqual(
            (later["material_angle"] - birth["material_angle"]) % (2 * model.math.pi),
            2 * model.DT * model.PROPAGATION_SPEED,
        )

    def test_candidate_rules_reinforce_only_recorded_local_encounters(self):
        control = model.simulate("long", "control", steps=400)
        pulse = model.simulate("long", "pulse", steps=400)
        dwell = model.simulate("long", "dwell", steps=400)
        self.assertFalse(any(event["reinforced"] for event in control["events"]))
        self.assertTrue(any(event["reinforced"] for event in pulse["events"]))
        self.assertTrue(any(event["reinforced"] for event in dwell["events"]))
        for result in (pulse, dwell):
            for event in result["events"]:
                for hit in event["reinforced"]:
                    sample = result["samples"][hit["frame"]]
                    trace = next(t for t in sample["traces"] if t["id"] == hit["trace_id"])
                    self.assertLessEqual(model.angular_distance(trace["world_angle"], 0), model.CONTACT_ANGLE)
                    self.assertNotEqual(trace["id"], event["id"])

    def test_disruption_forks_without_resetting_state_or_changing_discharge_schedule(self):
        baseline = model.simulate("long", "dwell", steps=400, disruption_step=160)
        altered = model.simulate("long", "dwell", disrupted=True, steps=400, disruption_step=160)
        self.assertEqual(baseline["samples"][:161], altered["samples"][:161])
        self.assertEqual(
            [event["frame"] for event in baseline["events"]],
            [event["frame"] for event in altered["events"]],
        )
        self.assertNotEqual(
            baseline["samples"][161]["ring_angles"],
            altered["samples"][161]["ring_angles"],
        )
        self.assertEqual(
            [t["id"] for t in baseline["samples"][160]["traces"]],
            [t["id"] for t in altered["samples"][160]["traces"]],
        )

    def test_invalid_inputs_fail_explicitly(self):
        with self.assertRaises(ValueError):
            model.simulate("unknown", "control")
        with self.assertRaises(ValueError):
            model.simulate("short", "control", disrupted=True)
        with self.assertRaises(ValueError):
            model.simulate("short", "control", initial_charge=0.3)

    def test_initial_charge_changes_discharge_phase_without_changing_cadence(self):
        baseline = model.simulate("short", "control", steps=64)
        shifted = model.simulate("short", "control", steps=64, initial_charge=0.5)
        self.assertEqual([event["frame"] for event in baseline["events"]], [32, 64])
        self.assertEqual([event["frame"] for event in shifted["events"]], [16, 48])
        self.assertEqual(shifted["samples"][0]["discharge_phase"], 0.5)
        self.assertEqual(shifted["samples"][16]["discharge_phase"], 0)

    def test_equal_occupancy_does_not_imply_same_trace(self):
        sample = {"discharge_phase": 0.25, "traces": [{
            "id": 1, "world_angle": 0.1, "material_angle": 0.2, "strength": 1
        }]}
        replacement = {"discharge_phase": 0.25, "traces": [{
            "id": 2, "world_angle": 0.1, "material_angle": 0.2, "strength": 1
        }]}
        before = analyze_ledger.window([sample])
        after = analyze_ledger.window([replacement])
        self.assertEqual(analyze_ledger.cosine(before[0], after[0]), 1)
        self.assertFalse(before[2] & after[2])
        self.assertIsNone(analyze_ledger.cosine([0.0], [1.0]))


if __name__ == "__main__":
    unittest.main()
