# Load test

The app is tested with 100 signed-in users at once, using [autocannon](https://github.com/mcollina/autocannon). With Docker running:

```bash
npm install
npm run load-test
```

It takes about two minutes. The test builds its own copy of the app from the current code and removes it afterwards, so your data is not touched.

## What it measures

- **Data:** 100 accounts, 300 servers and 864,000 readings, which is 8 hours of history for every server. All of it is made up.
- **Users:** 100 connections, each signed in as a different user. Each one asks for its own dashboard again as soon as the last one arrives, for three rounds of 20 seconds.
- **Servers:** meanwhile, all 300 send a reading every 10 seconds, like the real agent.
- **Correctness:** before and after the load, every user must get exactly their own servers.

The requests pass through the same nginx, Node.js and PostgreSQL containers as in a real deployment.

## Results

Measured on December 24, 2026 on a laptop (Intel Core i5-12450H) that ran both the app and the test:

| Round | Dashboards per second | Median | 99% within | Failed |
| --- | --- | --- | --- | --- |
| 1 | 867 | 112 ms | 145 ms | 0 of 17,343 |
| 2 | 891 | 109 ms | 149 ms | 0 of 17,814 |
| 3 | 911 | 106 ms | 156 ms | 0 of 18,225 |

All 1,950 new readings were accepted too.

This is the most the app can answer, because these users never pause. The result depends on what else the computer is doing: over four runs, nine of the twelve rounds were above 850 per second, and the slowest reached 660. No request failed in any of them.

The slowest requests take about 0.6 seconds. They are each user's first one, when all 100 arrive in the same instant.

## What it found

At first, requests began to fail after about 40 seconds. nginx opened a new connection to the backend for every request, and a finished connection keeps its port for another minute. After about 28,000 requests in a minute no port was left, and nginx answered with error 502.

nginx now reuses its connections (see [`frontend/nginx.conf`](../frontend/nginx.conf)). The first two rows compare the middle one of three rounds each, run in turns on the same copy of the app:

| | Before | After |
| --- | --- | --- |
| Dashboards per second | 710 | 861 |
| 99% within | 205 ms | 165 ms |
| Failed requests in a full run | over 25,000 | 0 |
