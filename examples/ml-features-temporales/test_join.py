import json
import unittest
from pathlib import Path
from join import build_rows


class HistoricalJoinTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((Path(__file__).parent / 'cases.json').read_text(encoding='utf-8'))

    def test_available_values_exclude_late_correction_and_preserve_missing_rows(self):
        self.assertEqual(build_rows(self.data), {'D1': 1, 'D2': 4, 'D3': None, 'D4': 5, 'D5': None})

    def test_event_time_only_uses_a_future_correction_for_the_first_decision(self):
        self.assertEqual(build_rows(self.data, False)['D1'], 3)

    def test_time_boundaries_are_inclusive_and_expired_values_become_missing(self):
        self.data['decisions'].extend([
            {'id': 'D6', 'entity': 'B', 'decision_min': 755},
            {'id': 'D7', 'entity': 'B', 'decision_min': 756},
            {'id': 'D8', 'entity': 'A', 'decision_min': 725},
        ])
        rows = build_rows(self.data)
        self.assertEqual((rows['D6'], rows['D7'], rows['D8']), (5, None, 2))

    def test_future_event_is_not_visible_even_if_available_early(self):
        self.data['features'].append({'id': 6, 'entity': 'A', 'event_min': 721, 'available_min': 719, 'value': 99})
        self.assertEqual(build_rows(self.data)['D1'], 1)

    def test_ties_use_latest_available_then_id(self):
        self.data['features'].append({'id': 6, 'entity': 'A', 'event_min': 690, 'available_min': 691, 'value': 22})
        self.assertEqual(build_rows(self.data)['D1'], 6)


if __name__ == '__main__':
    unittest.main()
