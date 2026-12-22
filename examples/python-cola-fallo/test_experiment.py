import asyncio
import unittest
from experiment import compare


class FailureTests(unittest.IsolatedAsyncioTestCase):
    async def test_gather_leaves_producer_pending_but_group_cancels(self):
        data = await asyncio.wait_for(compare(), timeout=3)
        self.assertEqual(data['gather'], {'worker_failed': True, 'producer_pending': True,
                                          'queued': 1, 'producer_cleaned': True})
        self.assertEqual(data['taskgroup'], {'worker_failed': True, 'producer_cancelled': True,
                                             'queued': 1, 'producer_cleaned': True})


if __name__ == '__main__':
    unittest.main()
