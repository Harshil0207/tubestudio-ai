import io
import json
import unittest
from unittest.mock import patch

from channel import generate


class Adapters(unittest.TestCase):
    def test_provider_contracts(self):
        result = dict(positioning="Plan", experiment="Brief", measure="Review")
        text = json.dumps(result)
        cases = [
            ("openai", "api.openai.com", "Authorization", {"output": [{"content": [{"type":"output_text","text":text}]}]}),
            ("claude", "api.anthropic.com", "X-api-key", {"content": [{"type":"text","text":text}]}),
            ("gemini", "generativelanguage.googleapis.com", "X-goog-api-key", {"candidates":[{"content":{"parts":[{"text":text}]}}]})
        ]
        for provider, host, header, payload in cases:
            with self.subTest(provider=provider), patch("urllib.request.build_opener") as build:
                worker = build.return_value
                worker.open.return_value = io.BytesIO(json.dumps(payload).encode())
                job = dict(provider=provider, key="fixture-secret", model="test", context={"titles":["Video"]})
                self.assertEqual(generate(job),result)
                req = worker.open.call_args.args[0]
                self.assertEqual(req.host,host)
                self.assertIn(job["key"], req.get_header(header))
                self.assertNotIn(job["key"],req.full_url + req.data.decode())


if __name__ == "__main__":
    unittest.main()

