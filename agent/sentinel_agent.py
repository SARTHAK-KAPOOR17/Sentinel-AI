"""Sentinel AI agent: reports this machine's health to a Sentinel AI backend.

Settings come from environment variables or from agent.env beside this file:
  SENTINEL_API_KEY   the key shown when you add a server in the dashboard
  SENTINEL_URL       backend address (default http://localhost:5001)
  SENTINEL_INTERVAL  seconds between readings (default 10)
"""

import json
import os
import platform
import socket
import sys
import time
import urllib.error
import urllib.request
from collections import deque
from pathlib import Path
from urllib.parse import urlparse

import psutil

SETTINGS_FILE = Path(__file__).with_name('agent.env')
# Readings kept while the backend is unreachable: one hour at the default interval.
MAX_BUFFERED_READINGS = 360
REQUEST_TIMEOUT_SECONDS = 10


class InvalidKeyError(Exception):
    """The backend does not accept this API key."""


def load_settings():
    settings = {}
    if SETTINGS_FILE.exists():
        for line in SETTINGS_FILE.read_text(encoding='utf-8-sig').splitlines():
            key, separator, value = line.partition('=')
            if separator and not key.strip().startswith('#'):
                settings[key.strip()] = value.strip().strip('"\'')
    settings.update({key: value for key, value in os.environ.items() if key.startswith('SENTINEL_')})
    return settings


def read_temperature():
    """Hottest sensor in Celsius, or None where the OS does not expose one (such as Windows)."""
    if not hasattr(psutil, 'sensors_temperatures'):
        return None
    readings = [
        sensor.current
        for sensors in psutil.sensors_temperatures().values()
        for sensor in sensors
        if sensor.current is not None and 0 < sensor.current < 150
    ]
    return max(readings, default=None)


class Collector:
    def __init__(self):
        self.disk_path = os.environ.get('SYSTEMDRIVE', 'C:') + '\\' if os.name == 'nt' else '/'
        self.last_bytes = self._network_bytes()
        self.last_time = time.monotonic()
        # The first call only sets the starting point; later calls return the
        # average CPU use since the previous call.
        psutil.cpu_percent(interval=None)

    @staticmethod
    def _network_bytes():
        counters = psutil.net_io_counters()
        return counters.bytes_sent + counters.bytes_recv if counters else 0

    def collect(self):
        now = time.monotonic()
        total_bytes = self._network_bytes()
        elapsed = max(now - self.last_time, 0.001)
        network = max(0, total_bytes - self.last_bytes) / elapsed / 1024
        self.last_bytes, self.last_time = total_bytes, now

        temperature = read_temperature()
        return {
            'cpu': psutil.cpu_percent(interval=None),
            'ram': psutil.virtual_memory().percent,
            'disk': psutil.disk_usage(self.disk_path).percent,
            'temperature': None if temperature is None else round(temperature, 1),
            'network': round(network, 1),
            'processes': len(psutil.pids()),
            'uptimeHours': round((time.time() - psutil.boot_time()) / 3600, 2),
        }


class Sender:
    def __init__(self, url, api_key):
        self.endpoint = url.rstrip('/') + '/ingest/telemetry'
        self.api_key = api_key
        self.host = {'hostname': socket.gethostname(), 'os': f'{platform.system()} {platform.release()}'}
        self.pending = deque(maxlen=MAX_BUFFERED_READINGS)
        self.latency = None

    def add(self, reading):
        # Latency is the round trip of the previous successful request.
        self.pending.append((time.monotonic(), {**reading, 'latency': self.latency}))

    def flush(self):
        """Send everything waiting. On failure the readings stay queued."""
        now = time.monotonic()
        body = json.dumps({
            'host': self.host,
            'readings': [{**reading, 'ageSeconds': round(now - taken, 1)} for taken, reading in self.pending],
        }).encode()
        request = urllib.request.Request(self.endpoint, data=body, method='POST', headers={
            'Authorization': f'Bearer {self.api_key}',
            'Content-Type': 'application/json',
            'User-Agent': 'sentinel-agent/1.0',
        })
        started = time.perf_counter()
        try:
            with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
                response.read()
        except urllib.error.HTTPError as error:
            if error.code == 401:
                raise InvalidKeyError from error
            raise
        self.latency = round((time.perf_counter() - started) * 1000, 1)
        sent = len(self.pending)
        self.pending.clear()
        return sent


def main():
    settings = load_settings()
    api_key = settings.get('SENTINEL_API_KEY')
    url = settings.get('SENTINEL_URL') or 'http://localhost:5001'
    if not api_key:
        sys.exit(f'Set SENTINEL_API_KEY, or put it in {SETTINGS_FILE}')
    try:
        interval = max(2.0, float(settings.get('SENTINEL_INTERVAL') or 10))
    except ValueError:
        sys.exit('SENTINEL_INTERVAL must be a number of seconds')

    parsed = urlparse(url)
    if parsed.scheme not in ('http', 'https') or not parsed.hostname:
        sys.exit('SENTINEL_URL must look like https://your-backend.example.com')
    if parsed.scheme == 'http' and parsed.hostname not in ('localhost', '127.0.0.1', '::1'):
        print('Warning: SENTINEL_URL uses http, so the API key is sent unencrypted.', flush=True)

    collector = Collector()
    sender = Sender(url, api_key)
    print(f'Reporting to {url} every {interval:g} seconds. Press Ctrl+C to stop.', flush=True)

    while True:
        time.sleep(interval)
        reading = collector.collect()
        sender.add(reading)
        stamp = time.strftime('%H:%M:%S')
        try:
            sent = sender.flush()
            usage = f"CPU {reading['cpu']}% RAM {reading['ram']}% disk {reading['disk']}%"
            print(f'{stamp} sent {sent}: {usage}', flush=True)
        except InvalidKeyError:
            sys.exit('The backend rejected this API key. Create a new key in the dashboard.')
        except (OSError, urllib.error.URLError) as error:
            print(f'{stamp} backend unavailable ({error}); {len(sender.pending)} reading(s) waiting', flush=True)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('Stopped.')
