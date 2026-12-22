from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory


def run():
    with TemporaryDirectory(prefix='generator-resource-') as tmp:
        good = Path(tmp) / 'good.txt'
        bad = Path(tmp) / 'bad.txt'
        good.write_text('10\n20\n', encoding='utf-8')
        bad.write_text('incorrecto\n', encoding='utf-8')

        def make_reader(path):
            opened = []
            def reader():
                with path.open(encoding='utf-8') as file:
                    opened.append(file)
                    for line in file:
                        yield int(line)
            return reader(), opened

        never, never_files = make_reader(good)
        never.close()
        unstarted = {'opened': len(never_files)}

        retained, retained_files = make_reader(good)
        alias = retained
        try:
            for _ in retained:
                break
            before = retained_files[0].closed
            alias.close()
            after = retained_files[0].closed
            break_retained = {'opened': len(retained_files), 'closed_before': before, 'closed_after': after}
        finally:
            retained.close()

        complete, complete_files = make_reader(good)
        values = list(complete)
        exhausted = {'values': values, 'closed': complete_files[0].closed}

        invalid, invalid_files = make_reader(bad)
        try:
            next(invalid)
            raise AssertionError('Se esperaba una línea inválida')
        except ValueError as error:
            invalid_result = {'error': type(error).__name__, 'closed': invalid_files[0].closed}
        finally:
            invalid.close()

        early, early_files = make_reader(good)
        with closing(early):
            for _ in early:
                break
            inside = early_files[0].closed
        closing_result = {'closed_inside': inside, 'closed_after': early_files[0].closed}
        return {'unstarted': unstarted, 'break_retained': break_retained,
                'exhausted': exhausted, 'invalid': invalid_result, 'closing': closing_result}
