from dataclasses import dataclass
from fractions import Fraction


@dataclass(frozen=True)
class Row:
    id: str
    group: str
    baseline_correct: bool
    candidate_correct: bool


def fixture():
    # Resultados sintéticos emparejados, no predicciones de un modelo real.
    return ([Row(f'c{i}', 'comun', i < 80, i < 85) for i in range(90)]
            + [Row(f'r{i}', 'raro', i < 8, i < 3) for i in range(10)])


def evaluate(rows, required_groups, minimum, max_drop):
    if not rows or not required_groups or minimum < 1 or not 0 <= max_drop <= 1:
        raise ValueError('Datos o política inválidos')
    if len({r.id for r in rows}) != len(rows):
        raise ValueError('Identificador duplicado')
    if any(not isinstance(r.baseline_correct, bool) or not isinstance(r.candidate_correct, bool) for r in rows):
        raise ValueError('Cada resultado debe ser booleano')

    def metric(selected):
        n = len(selected)
        baseline = sum(r.baseline_correct for r in selected)
        candidate = sum(r.candidate_correct for r in selected)
        return {'total': n, 'baseline': baseline, 'candidate': candidate,
                'passes': Fraction(baseline - candidate, n) <= max_drop}

    global_result = metric(rows)
    groups = {}
    for group in sorted(required_groups):
        selected = [r for r in rows if r.group == group]
        if len(selected) < minimum:
            groups[group] = {'status': 'insufficient', 'total': len(selected)}
        else:
            groups[group] = {'status': 'evaluated', **metric(selected)}
    if any(g['status'] == 'insufficient' for g in groups.values()):
        decision = 'insufficient'
    elif not global_result['passes'] or any(not g['passes'] for g in groups.values()):
        decision = 'reject'
    else:
        decision = 'pass'
    return {'global': global_result, 'groups': groups, 'decision': decision}
