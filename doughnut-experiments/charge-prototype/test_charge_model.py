import unittest
import copy
import json
from charge_model import Candidate, VertexState, step
from charge_checkpoint import checkpoint, restore


class ChargeModelTests(unittest.TestCase):
    def simulate(self, candidate, supply=.4, frames=240):
        state = VertexState()
        results = [step(state, candidate, 1 / 24, supply) for _ in range(frames)]
        return state, results

    def test_charge_accumulates_without_discharge_when_geometry_blocks(self):
        for candidate in (Candidate("frame", 2.0, 1), Candidate("frame", .2, 0)):
            state, results = self.simulate(candidate)
            self.assertEqual(state.charge, 1)
            self.assertTrue(all(result.phase == "dormant" for result in results))

    def test_good_geometry_develops_then_discharges_and_drains(self):
        state, results = self.simulate(Candidate("frame", .25, .9))
        self.assertTrue(any(result.phase == "partial" for result in results))
        index = next(i for i, result in enumerate(results) if result.phase == "discharge")
        event = results[index]
        self.assertGreater(event.charge_before, event.charge_after)
        self.assertAlmostEqual(event.charge_before - event.charge_after, event.released)
        self.assertNotEqual(results[index + 1].phase, "discharge")

    def test_partial_path_does_not_imply_conduction(self):
        state, results = self.simulate(Candidate("frame", .85, .9))
        self.assertTrue(any(result.phase == "partial" for result in results))
        self.assertFalse(any(result.phase == "discharge" for result in results))
        self.assertEqual(state.charge, 1)

    def test_supply_and_geometry_change_events_not_a_flash_schedule(self):
        _, near = self.simulate(Candidate("frame", .25, .9))
        _, distant = self.simulate(Candidate("frame", 1.8, .9))
        _, no_supply = self.simulate(Candidate("frame", .25, .9), supply=0)
        self.assertNotEqual([r.phase for r in near], [r.phase for r in distant])
        self.assertFalse(any(r.phase == "discharge" for r in no_supply))
        self.assertEqual(near, self.simulate(Candidate("frame", .25, .9))[1])

    def test_invalid_inputs_are_reported(self):
        for candidate in (Candidate("frame", -1, 1), Candidate("frame", .2, float("nan"))):
            with self.assertRaises(ValueError):
                step(VertexState(), candidate, 1 / 24, .4)

    def test_checkpoint_resume_matches_uninterrupted_state_and_events(self):
        candidate = Candidate("frame", .25, .9)
        states = [VertexState()]
        expected = []
        saved = None
        for frame in range(1, 2161):
            expected.append(step(states[0], candidate, 1 / 24, .12))
            if frame == 720:
                saved = json.loads(json.dumps(checkpoint(states, frame, 1 / 24, [.12])))
        resumed = restore(saved, 721, 1 / 24, [.12])
        actual = [step(resumed[0], candidate, 1 / 24, .12) for _ in range(721, 2161)]
        self.assertEqual(actual, expected[720:])
        self.assertEqual(resumed, states)
        reset_state = VertexState()
        self.assertNotEqual(actual, [step(reset_state, candidate, 1 / 24, .12) for _ in range(721, 2161)])

    def test_checkpoint_rejects_gaps_model_changes_and_invalid_state(self):
        saved = checkpoint([VertexState()], 720, 1 / 24, [.12])
        for key, value in (("last_frame", 719), ("dt", 1/30), ("model_sha256", "different")):
            invalid = {**saved, key: value}
            with self.assertRaises(ValueError):
                restore(invalid, 721, 1 / 24, [.12])
        invalid = copy.deepcopy(saved)
        invalid["vertices"][0]["charge"] = float("nan")
        with self.assertRaises(ValueError):
            restore(invalid, 721, 1 / 24, [.12])


if __name__ == "__main__":
    unittest.main()
