import unittest

import membrane_pressure as membrane


class MembranePressureTests(unittest.TestCase):
    def test_zero_charge_and_closed_alignment_create_no_pull(self):
        for charge, orientation in ((0, 1), (1, 0)):
            self.assertEqual(membrane.target_deflection((0, 0, 0), 0, [((0, 0, -2), membrane.reading(charge, orientation))]), 0)

    def test_pressure_deforms_toward_source_and_fixes_the_rim(self):
        pressure = membrane.reading(1, 1)
        near = membrane.target_deflection((0, 0, 0), 0, [((0, 0, -1), pressure)])
        far = membrane.target_deflection((0, 0, 0), 0, [((0, 0, -4), pressure)])
        self.assertLess(near, far)
        self.assertLess(far, 0)
        self.assertEqual(membrane.target_deflection((3, 0, 0), 1, [((0, 0, -1), pressure)]), 0)
        self.assertGreater(membrane.target_deflection((0, 0, 0), 0, [((0, 0, 1), pressure)]), 0)

    def test_relaxation_carries_previous_deflection_without_forced_oscillation(self):
        self.assertEqual(membrane.respond(0, 0, 1 / 24), 0)
        value = membrane.respond(-0.5, 0, 1 / 24)
        self.assertGreater(value, -0.5)
        self.assertLess(value, 0)
        self.assertRaises(ValueError, membrane.reading, 2, 1)
        self.assertRaises(ValueError, membrane.respond, 0, 0, 0)

    def test_discharge_reduces_one_source_without_removing_the_others(self):
        before = [((0, 0, -2), membrane.reading(1, 1)) for _ in range(6)]
        after = before.copy()
        after[5] = ((0, 0, -2), membrane.reading(0.3, 1))
        initial = membrane.target_deflection((0, 0, 0), 0, before)
        target = membrane.target_deflection((0, 0, 0), 0, after)
        self.assertGreater(target, initial)
        self.assertLess(target, 0)
        carried = membrane.respond(initial, target, 1 / 24)
        self.assertGreater(carried, initial)
        self.assertLess(carried, target)

    def test_pressure_removal_relaxes_existing_state_instead_of_resetting(self):
        values = [-0.5]
        for _ in range(24):
            values.append(membrane.respond(values[-1], 0, 1 / 24))
        self.assertTrue(all(first < second < 0 for first, second in zip(values, values[1:])))
        self.assertLess(abs(values[-1]), abs(values[0]) * 0.02)


if __name__ == "__main__":
    unittest.main()
