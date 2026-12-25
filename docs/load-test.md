# Load test

The app is tested with 100 signed-in users at once, using [autocannon](https://github.com/mcollina/autocannon). With Docker running:

```bash
npm install
npm run load-test
```

It takes about three minutes. The test builds its own copy of the app from the current code and removes it afterwards, so your data is not touched.

## What it measures

- **Data:** 100 accounts, 300 servers and 864,000 readings, which is 8 hours of history for every server. All of it is made up.
- **Users:** 100 connections, each signed in as a different user. Each one asks for its own dashboard again as soon as the last one arrives, for three rounds of 20 seconds.
- **Servers:** meanwhile, all 300 send a reading every 10 seconds, like the real agent.
- **Correctness:** before and after the load, every user must get exactly their own servers.

The requests pass through the same nginx, Node.js, Redis and PostgreSQL containers as in a real deployment.

## Results

Measured on December 25, 2026 on a laptop (Intel Core i5-12450H) that ran both the app and the test:

| Round | Dashboards per second | Median | 99% within | Failed |
| --- | --- | --- | --- | --- |
| 1 | 1,396 | 69 ms | 102 ms | 0 of 27,918 |
| 2 | 1,432 | 66 ms | 101 ms | 0 of 28,642 |
| 3 | 1,433 | 65 ms | 108 ms | 0 of 28,650 |

All 1,950 new readings were accepted too.

This is the most the app can answer, because these users never pause. The result also depends on what else the computer is doing.

The slowest requests take about 0.5 seconds. They are each user's first one, when all 100 arrive in the same instant.

## What it changed

### Redis takes the load off the database

Every dashboard used to need two database queries, although most of its data had not changed. Now the backend keeps users, server lists and each server's newest 60 readings in Redis, and a new reading is added there right after it is saved. Both versions were tested on the same day, one after the other. The table shows the middle one of three rounds:

| | Without Redis | With Redis |
| --- | --- | --- |
| Dashboards per second | 920 | 1,432 |
| 99% within | 166 ms | 102 ms |
| Database queries in the whole test | 123,112 | 2,808 |

Most of the remaining queries save new readings. The rest load what Redis forgets after a minute, which limits the damage if a change is ever missed.

### nginx ran out of connections

At first, requests began to fail after about 40 seconds. nginx opened a new connection to the backend for every request, and a finished connection keeps its port for another minute. After about 28,000 requests in a minute no port was left, and nginx answered with error 502.

nginx now reuses its connections (see [`frontend/nginx.conf`](../frontend/nginx.conf)). The first two rows compare the middle one of three rounds each, run in turns on the same copy of the app, before Redis was added:

| | Before | After |
| --- | --- | --- |
| Dashboards per second | 710 | 861 |
| 99% within | 205 ms | 165 ms |
| Failed requests in a full run | over 25,000 | 0 |
