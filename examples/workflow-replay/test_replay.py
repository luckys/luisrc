import json
import unittest
from replay import NonDeterministic, Recorder, Replayer, demo, nondeterministic_flow, recorded_decision_flow


class ReplayTest(unittest.TestCase):
    def test_external_hour_change_changes_recorded_command(self):
        recorder = Recorder(lambda name, args: 'ok')
        nondeterministic_flow(recorder, 9)
        with self.assertRaises(NonDeterministic):
            nondeterministic_flow(Replayer(recorder.history), 18)

    def test_recorded_decision_replays_without_executing_activity(self):
        calls = []
        def activity(name, args):
            calls.append(name)
            return 'express' if name == 'choose_shipping' else 'ok'
        recorder = Recorder(activity)
        recorded_decision_flow(recorder)
        history = json.loads(json.dumps(recorder.history))
        before = list(calls)
        self.assertEqual(recorded_decision_flow(Replayer(history)), 'express')
        self.assertEqual(calls, before)

    def test_unconsumed_or_missing_history_is_rejected(self):
        recorder = Recorder(lambda name, args: 'express')
        recorded_decision_flow(recorder)
        with self.assertRaises(NonDeterministic):
            recorded_decision_flow(Replayer(recorder.history[:-1]))
        with self.assertRaises(NonDeterministic):
            recorded_decision_flow(Replayer(recorder.history + [recorder.history[0]]))

    def test_changed_arguments_are_rejected_in_this_simulator(self):
        recorder = Recorder(lambda name, args: 'ok')
        nondeterministic_flow(recorder, 9)
        with self.assertRaises(NonDeterministic):
            Replayer(recorder.history).call('reserve', {'order': 'different'})

    def test_demo_outputs(self):
        self.assertEqual(demo(), {'unrecorded_branch': 'mismatch', 'recorded_decision': 'express',
                                  'replay_activity_calls': 0, 'recorded_steps': ['reserve', 'choose_shipping', 'ship']})


if __name__ == '__main__':
    unittest.main()
