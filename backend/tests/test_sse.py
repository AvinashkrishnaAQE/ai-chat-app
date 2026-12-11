import json
import unittest

from app.utils.sse import format_sse_event


class TestSSEUtils(unittest.TestCase):
    def test_format_sse_event(self):
        frame = format_sse_event("token", {"content": "hello"})
        self.assertTrue(frame.startswith("event: token\ndata: "))
        self.assertTrue(frame.endswith("\n\n"))

        data_line = frame.splitlines()[1]
        self.assertEqual(
            json.loads(data_line.removeprefix("data: ")), {"content": "hello"}
        )


if __name__ == "__main__":
    unittest.main()
