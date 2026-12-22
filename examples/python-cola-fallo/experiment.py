import asyncio


class WorkerFailure(Exception):
    pass


async def producer(queue, blocked, cleaned):
    try:
        await queue.put(0)
        await queue.put(1)
        blocked.set()  # La cola está llena; el siguiente put tendrá que esperar.
        await queue.put(2)
    finally:
        cleaned.set()


async def worker(queue, blocked):
    await queue.get()
    await blocked.wait()
    raise WorkerFailure('fallo simulado')


async def gather_case():
    queue, blocked, cleaned = asyncio.Queue(maxsize=1), asyncio.Event(), asyncio.Event()
    p = asyncio.create_task(producer(queue, blocked, cleaned))
    w = asyncio.create_task(worker(queue, blocked))
    try:
        try:
            await asyncio.gather(p, w)
        except WorkerFailure:
            pending, queued = not p.done(), queue.qsize()
        else:
            raise AssertionError('Se esperaba un fallo')
    finally:
        p.cancel()
        await asyncio.gather(p, w, return_exceptions=True)
    return {'worker_failed': True, 'producer_pending': pending, 'queued': queued, 'producer_cleaned': cleaned.is_set()}


async def group_case():
    queue, blocked, cleaned = asyncio.Queue(maxsize=1), asyncio.Event(), asyncio.Event()
    failed = False
    try:
        async with asyncio.TaskGroup() as group:
            p = group.create_task(producer(queue, blocked, cleaned))
            group.create_task(worker(queue, blocked))
    except* WorkerFailure:
        failed = True
    return {'worker_failed': failed, 'producer_cancelled': p.cancelled(),
            'queued': queue.qsize(), 'producer_cleaned': cleaned.is_set()}


async def compare():
    return {'gather': await asyncio.wait_for(gather_case(), timeout=2),
            'taskgroup': await asyncio.wait_for(group_case(), timeout=2)}
