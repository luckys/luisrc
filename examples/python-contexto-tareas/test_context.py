import asyncio
import unittest
from context_demo import (executor_snapshot, metadata, request_id, scheduled_thread_snapshot,
                          shared_mutable, task_snapshot, thread_snapshot)


class ContextTests(unittest.IsolatedAsyncioTestCase):
    async def test_task_copies_context_at_creation(self):
        self.assertEqual(await task_snapshot(), {'child': 'A', 'parent': 'B'})

    async def test_to_thread_awaited_later_sees_context_when_it_starts(self):
        self.assertEqual(await thread_snapshot(), {'thread': 'B', 'parent': 'B'})

    async def test_to_thread_scheduled_in_task_gets_task_context(self):
        self.assertEqual(await scheduled_thread_snapshot(), {'thread': 'A', 'parent': 'B'})

    async def test_executor_is_not_implicitly_propagated_but_can_use_copy(self):
        self.assertEqual(await executor_snapshot(), {'executor_plain': 'unset', 'executor_copied': 'A', 'parent': 'A'})

    async def test_mutation_shared_but_rebinding_is_local(self):
        self.assertEqual(await shared_mutable(), {'child_after_set': ['replacement'], 'parent_after_child': ['child']})

    async def test_parent_context_is_restored_after_helper(self):
        original = request_id.set('before')
        try:
            self.assertEqual((await task_snapshot())['parent'], 'B')
            self.assertEqual(request_id.get(), 'before')
        finally:
            request_id.reset(original)


    async def test_token_restores_context_after_exception(self):
        async def handler():
            token = request_id.set('inside')
            try:
                raise RuntimeError('failure')
            finally:
                request_id.reset(token)
        token = request_id.set('outside')
        try:
            with self.assertRaises(RuntimeError):
                await handler()
            self.assertEqual(request_id.get(), 'outside')
        finally:
            request_id.reset(token)

    async def test_thread_rebinding_does_not_change_parent_context(self):
        token = request_id.set('parent')
        try:
            def worker():
                request_id.set('worker')
                return request_id.get()
            self.assertEqual(await asyncio.to_thread(worker), 'worker')
            self.assertEqual(request_id.get(), 'parent')
        finally:
            request_id.reset(token)


if __name__ == '__main__':
    unittest.main()
