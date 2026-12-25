"""Tests for the agent. Run them from the agent folder: python -m unittest discover tests"""

import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sentinel_agent as agent  # noqa: E402

READING = {'cpu': 12.5, 'ram': 40.0, 'disk': 55.0}


class FakeResponse(io.BytesIO):
    status = 202


class SenderTest(unittest.TestCase):
    def setUp(self):
        self.sender = agent.Sender('https://sentinel.example/', 'test-key')

    def test_sends_waiting_readings_with_their_age(self):
        with mock.patch.object(agent.time, 'monotonic', return_value=100):
            self.sender.add(READING)
        with (
            mock.patch.object(agent.time, 'monotonic', return_value=130),
            mock.patch.object(agent.urllib.request, 'urlopen', return_value=FakeResponse()) as urlopen,
        ):
            self.assertEqual(self.sender.flush(), 1)
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, 'https://sentinel.example/ingest/telemetry')
        self.assertEqual(request.get_header('Authorization'), 'Bearer test-key')
        body = json.loads(request.data)
        self.assertEqual(body['readings'][0]['ageSeconds'], 30)
        self.assertEqual(body['readings'][0]['cpu'], 12.5)
        self.assertEqual(len(self.sender.pending), 0)

    def test_keeps_readings_while_the_backend_is_unreachable(self):
        self.sender.add(READING)
        unreachable = urllib.error.URLError('down')
        with (
            mock.patch.object(agent.urllib.request, 'urlopen', side_effect=unreachable),
            self.assertRaises(urllib.error.URLError),
        ):
            self.sender.flush()
        self.assertEqual(len(self.sender.pending), 1)

    def test_drops_the_oldest_readings_when_the_buffer_is_full(self):
        for number in range(agent.MAX_BUFFERED_READINGS + 5):
            self.sender.add({**READING, 'processes': number})
        self.assertEqual(len(self.sender.pending), agent.MAX_BUFFERED_READINGS)
        self.assertEqual(self.sender.pending[0][1]['processes'], 5)

    def test_reports_a_rejected_key(self):
        self.sender.add(READING)
        rejected = urllib.error.HTTPError('https://sentinel.example', 401, 'Unauthorized', {}, io.BytesIO())
        with (
            mock.patch.object(agent.urllib.request, 'urlopen', side_effect=rejected),
            self.assertRaises(agent.InvalidKeyError),
        ):
            self.sender.flush()


class CollectorTest(unittest.TestCase):
    def test_reads_this_machine(self):
        reading = agent.Collector().collect()
        for name in ('cpu', 'ram', 'disk'):
            self.assertTrue(0 <= reading[name] <= 100, name)
        self.assertGreater(reading['processes'], 0)
        self.assertGreaterEqual(reading['network'], 0)


class SettingsTest(unittest.TestCase):
    def test_environment_variables_win_over_the_file(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'agent.env'
            lines = ['# comment', 'SENTINEL_URL="https://file.example"', 'SENTINEL_API_KEY=from-file']
            file.write_text('\n'.join(lines), encoding='utf-8')
            with (
                mock.patch.object(agent, 'SETTINGS_FILE', file),
                mock.patch.dict(os.environ, {'SENTINEL_API_KEY': 'from-environment'}),
            ):
                settings = agent.load_settings()
        self.assertEqual(settings['SENTINEL_URL'], 'https://file.example')
        self.assertEqual(settings['SENTINEL_API_KEY'], 'from-environment')


if __name__ == '__main__':
    unittest.main()
