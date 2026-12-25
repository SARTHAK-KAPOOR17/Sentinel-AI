# Load test

The app is tested with 100 signed-in users at once, using [autocannon](https://github.com/mcollina/autocannon). With Docker running:

```bash
npm install
npm run load-test
```

It takes about two minutes. The test builds its own copy of the app from the current code and removes it afterwards, so your data is not touched.

## What it measures

- **Data:** 100 accounts, 300 servers and 864,000 readings, which is 8 hours of history for every server. All of it is made up.
- **Users:** 100 connections, each signed in as a different user. Each one opens the overview of its own servers again and again, for three rounds of 20 seconds. That takes three requests: the servers with their present state, their last 24 hours, and the newest alerts.
- **Servers:** meanwhile, all 300 send a reading every 10 seconds, like the real agent.
- **Correctness:** before and after the load, every user must get exactly their own servers.

The requests pass through the same nginx, Node.js, Redis and PostgreSQL containers as in a real deployment.

## Results

Measured on December 25, 2026 on a laptop (Intel Core i5-12450H) that ran both the app and the test:

| Round | Requests per second | Median | 99% within | Failed | Overviews per second |
| --- | --- | --- | --- | --- | --- |
| 1 | 2,812 | 34 ms | 54 ms | 0 of 56,230 | 937 |
| 2 | 2,864 | 33 ms | 56 ms | 0 of 57,264 | 955 |
| 3 | 2,876 | 33 ms | 57 ms | 0 of 57,510 | 959 |

All 2,160 new readings were accepted too. PostgreSQL had to answer 3,785 queries in the whole test, most of them to save these readings.

This is the most the app can answer, because these users never pause. The result also depends on what else the computer is doing.

## What it changed

### One request still went to the database

Everything that people see often comes from Redis. But when the overview got its own request for the newest alerts, the test counted 58,992 database queries, about one for every overview that was opened. The list was read from PostgreSQL each time. Now it is kept in Redis until an alert opens, changes or closes:

| | Before | After |
| --- | --- | --- |
| Database queries in the whole test | 58,992 | 3,785 |
| Requests per second | 2,377 | 2,864 |
| 99% within | 67 ms | 56 ms |

A [backend test](../backend/test/cache.test.js) now makes sure that an overview is opened again without a single query.

### Redis takes the load off the database

Before Redis, every dashboard needed two database queries, although most of its data had not changed. Since then, the backend keeps users, server lists and each server's newest readings in Redis, and adds a new reading there right after it is saved. This was measured when a dashboard was still one large request. Both versions were tested on the same day, one after the other. The table shows the middle one of three rounds:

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
