"""Modelo didáctico de registro y replay; no implementa un motor de workflows."""
import json


class NonDeterministic(Exception):
    pass


class Recorder:
    def __init__(self, activities):
        self.activities = activities
        self.history = []

    def call(self, name, args):
        result = self.activities(name, args)
        self.history.append({'name': name, 'args': args, 'result': result})
        return result

    def finish(self):
        pass


class Replayer:
    def __init__(self, history):
        self.history = history
        self.position = 0

    def call(self, name, args):
        if self.position >= len(self.history):
            raise NonDeterministic('El workflow solicita un paso ausente en la historia')
        entry = self.history[self.position]
        if entry['name'] != name or entry['args'] != args:
            raise NonDeterministic(f"Paso {self.position}: esperado {entry['name']}, recibido {name}")
        self.position += 1
        return entry['result']

    def finish(self):
        if self.position != len(self.history):
            raise NonDeterministic('La historia contiene pasos que el workflow no solicitó')


def nondeterministic_flow(engine, local_hour):
    engine.call('reserve', {'order': 'demo-1'})
    method = 'express' if local_hour < 12 else 'standard'
    engine.call('ship_express' if method == 'express' else 'ship_standard', {'order': 'demo-1'})
    engine.finish()
    return method


def recorded_decision_flow(engine):
    engine.call('reserve', {'order': 'demo-1'})
    method = engine.call('choose_shipping', {'order': 'demo-1'})
    engine.call('ship', {'method': method})
    engine.finish()
    return method


def demo():
    effects = []
    def fake_activity(name, args):
        effects.append(name)
        return 'express' if name == 'choose_shipping' else 'ok'

    bad = Recorder(fake_activity)
    nondeterministic_flow(bad, 9)
    bad_history = json.loads(json.dumps(bad.history))
    try:
        nondeterministic_flow(Replayer(bad_history), 18)
    except NonDeterministic:
        bad_result = 'mismatch'
    else:
        bad_result = 'matched'

    good = Recorder(fake_activity)
    recorded_decision_flow(good)
    history = json.loads(json.dumps(good.history))
    before = len(effects)
    result = recorded_decision_flow(Replayer(history))
    return {'unrecorded_branch': bad_result, 'recorded_decision': result,
            'replay_activity_calls': len(effects) - before,
            'recorded_steps': [event['name'] for event in history]}


if __name__ == '__main__':
    print(json.dumps(demo(), ensure_ascii=False, indent=2))
