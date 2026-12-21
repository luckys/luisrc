"""Casos aislados sobre copias de contexto en tareas e hilos de asyncio."""
import asyncio
import contextvars
import json
from concurrent.futures import ThreadPoolExecutor

request_id = contextvars.ContextVar('request_id', default='unset')
metadata = contextvars.ContextVar('metadata')


async def task_snapshot():
    parent = request_id.set('A')
    try:
        async def read():
            return request_id.get()
        task = asyncio.create_task(read())
        request_id.set('B')
        return {'child': await task, 'parent': request_id.get()}
    finally:
        request_id.reset(parent)


async def thread_snapshot():
    parent = request_id.set('A')
    try:
        pending = asyncio.to_thread(request_id.get)
        request_id.set('B')
        return {'thread': await pending, 'parent': request_id.get()}
    finally:
        request_id.reset(parent)


async def scheduled_thread_snapshot():
    parent = request_id.set('A')
    try:
        task = asyncio.create_task(asyncio.to_thread(request_id.get))
        request_id.set('B')
        return {'thread': await task, 'parent': request_id.get()}
    finally:
        request_id.reset(parent)


async def executor_snapshot():
    parent = request_id.set('A')
    try:
        loop = asyncio.get_running_loop()
        # Un executor recién creado evita heredar residuos de pruebas anteriores.
        with ThreadPoolExecutor(max_workers=1) as pool:
            plain = await loop.run_in_executor(pool, request_id.get)
            context = contextvars.copy_context()
            copied = await loop.run_in_executor(pool, context.run, request_id.get)
        return {'executor_plain': plain, 'executor_copied': copied, 'parent': request_id.get()}
    finally:
        request_id.reset(parent)


async def shared_mutable():
    parent = metadata.set({'tags': []})
    try:
        async def child():
            metadata.get()['tags'].append('child')
            metadata.set({'tags': ['replacement']})
            return metadata.get()['tags'][:]
        child_value = await asyncio.create_task(child())
        return {'child_after_set': child_value, 'parent_after_child': metadata.get()['tags'][:]}
    finally:
        metadata.reset(parent)


async def all_cases():
    return {'task': await task_snapshot(), 'to_thread_awaited': await thread_snapshot(),
            'to_thread_task': await scheduled_thread_snapshot(), 'executor': await executor_snapshot(),
            'mutable': await shared_mutable()}


if __name__ == '__main__':
    print(json.dumps(asyncio.run(all_cases()), ensure_ascii=False, indent=2))
