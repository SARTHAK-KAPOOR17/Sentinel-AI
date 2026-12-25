# Sentinel AI

[![Tests](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/tests.yml)
[![Docker](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/docker.yml/badge.svg?branch=main)](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/docker.yml)

Sentinel AI monitors real machines. A small Python agent on each machine reports CPU, RAM, disk, network and temperature. The backend stores the readings in PostgreSQL, scores each machine's risk, and streams the result to a live React dashboard.

**[Open the live demo](https://sentinel-sarthak.malaysiawest.cloudapp.azure.com)** and choose *View the live demo*. It shows the readings of the server it runs on, and needs no account.

![Dashboard showing a Windows workstation with a memory warning, its current readings and history charts](docs/images/dashboard.webp)

## Features

- **Real telemetry** from any Windows, Linux or macOS machine that runs the agent.
- **One API key per server.** Only a hash is stored, and keys can be replaced or revoked at any time.
- **Survives outages.** The agent keeps up to an hour of readings while the backend is unreachable, then sends them.
- **Offline detection** when an agent stops reporting.
- **Explainable risk score** showing which resource caused it and what to do.
- **Live dashboard** with history charts, alerts, a what-if test and PDF reports.
- **Public demo.** An optional read-only demo lets visitors look around without an account.
- **Private accounts.** Users see only their own servers. Sign in with email and password, or optionally Google or GitHub.

## Architecture

```text
Monitored machine            Backend (Node, port 5001)            Browser
+------------------+  HTTPS  +-----------------------------+      +-----------------+
| sentinel_agent.py| ------> | /ingest/telemetry (API key) |      | React dashboard |
| psutil readings  |         | validation, risk score      | ---> | REST + Socket.IO|
+------------------+         | /api, /auth (JWT)           |      +-----------------+
                             +--------------+--------------+
                                            |
                                       PostgreSQL
                              users, servers, telemetry
```

| Folder | Contents |
| --- | --- |
| `agent/` | Python monitoring agent |
| `backend/` | Express API, Socket.IO, authentication, database access, tests |
| `frontend/` | React and Vite dashboard |
| `ml/`, `datasets/` | Offline model experiments, not used by the running app |

## Run it with Docker

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose. Copy `.env.example` to `.env` and give `POSTGRES_PASSWORD` and `JWT_SECRET` a different long random value each, for example from `openssl rand -hex 32`. Then:

```bash
docker compose up --build -d
```

Open http://localhost:8080. This starts four containers:

| Container | Contents |
| --- | --- |
| `web` | nginx: serves the dashboard and passes API traffic to the backend. The only one reachable from outside |
| `backend` | The API, in production mode |
| `db` | PostgreSQL 17, with its data in a Docker volume |
| `cache` | Redis 8 for data that is read often, and for counting requests. The app also works without it, only slower |

`docker compose down` stops everything and keeps the data. Adding `-v` **deletes the data** too. The database password is set on the first start, so changing it in `.env` later stops the backend from connecting.

Run the agent directly on each machine you want to monitor, not in a container, where it would report the container's view instead. Use `http://localhost:8080` as its `SENTINEL_URL`; the dashboard fills this in for you.

## Run it for development

You need Node.js 22 or newer and Python 3.10 or newer. You do **not** need to install PostgreSQL: without database settings, the backend runs an embedded PostgreSQL ([PGlite](https://pglite.dev)) and saves its data in `backend/.data`.

```bash
npm install
npm run install:all
npm run dev
```

Open http://localhost:5173, create an account and add a server. The dashboard then shows an API key and the commands to start the agent:

```bash
cd agent
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt    # Windows
.venv\Scripts\python sentinel_agent.py
```

On Linux and macOS, use `.venv/bin/python` instead.

### Agent settings

Set these as environment variables or in `agent/agent.env`:

| Setting | Default | Purpose |
| --- | --- | --- |
| `SENTINEL_API_KEY` | required | The key shown when you add a server |
| `SENTINEL_URL` | `http://localhost:5001` | Backend address. Use HTTPS outside your own machine |
| `SENTINEL_INTERVAL` | `10` | Seconds between readings |

Windows does not expose temperature sensors to the agent, so temperature shows as a dash there.

### Tests

```bash
npm test --prefix backend
```

The tests start the real server with a temporary in-memory database. The Redis tests need a Redis server that may be emptied, and are skipped without one: `TEST_REDIS_URL=redis://localhost:6379`.

On every pull request, [GitHub Actions](.github/workflows/tests.yml) runs these tests on Node.js 22 and 26. A [second workflow](.github/workflows/docker.yml) builds the containers, reports the test machine with the real agent, and checks that the data survives replacing every container. It also runs the deployment script on clean Ubuntu machines.

### Load test

```bash
npm run load-test
```

With 100 signed-in users at once, the app answers about 1,400 dashboard requests per second on a laptop, 99% of them within about 110 ms and none failing. The [load test report](docs/load-test.md) explains how this is measured, what Redis changed, and the bug it uncovered.

## Risk score

![Risk checks explaining how a server's score was worked out, beside the risk radar](docs/images/risk-score.webp)

The score is a set of rules, not a trained model. Each resource scores 60 at its warning threshold and 85 at its critical one. The server takes the score of its most stressed resource.

| Resource | Warning | Critical |
| --- | --- | --- |
| CPU (average of the last 6 readings) | 75% | 90% |
| RAM | 80% | 92% |
| Disk | 80% | 92% |
| Temperature | 75 C | 88 C |

A server that has been silent for 40 seconds is marked offline and gets no score.

The scripts in `ml/` train on synthetic data and are kept for experiments. Predicting overloads from the telemetry collected here is the next planned step.

## API

Agents authenticate with `Authorization: Bearer <server API key>`:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/ingest/telemetry` | Send 1 to 500 readings, at most one request per second |

```json
{
  "host": { "hostname": "web-1", "os": "Linux 6.8" },
  "readings": [
    { "ageSeconds": 0, "cpu": 21.5, "ram": 63.2, "disk": 40.1, "network": 12.4, "processes": 210 }
  ]
}
```

`ageSeconds`, `cpu`, `ram` and `disk` are required. `temperature`, `network` (KB/s), `latency` (ms), `processes` and `uptimeHours` are optional.

The dashboard signs in through `/auth/signup` or `/auth/login`. Both set a session cookie that scripts on the page cannot read:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/auth/me` | The signed-in user, or `null` |
| `POST` | `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` | Links by email |
| `PATCH`, `DELETE` | `/api/account` | Change your name and whether you get alert emails, or delete your account |
| `POST` | `/api/account/password`, `/api/account/sign-out-everywhere` | Both end all other sessions |
| `GET` | `/api/dashboard` | Servers, alerts and summary |
| `GET`, `POST` | `/api/servers` | List servers, or add one and receive its API key |
| `GET`, `PATCH`, `DELETE` | `/api/servers/:id` | Read, change or delete one server |
| `GET` | `/api/servers/:id/history?range=24h` | Averages and peaks over `1h`, `24h`, `7d` or `30d`, and the availability |
| `POST` | `/api/servers/:id/rotate-key` | Replace the API key |
| `GET` | `/api/alerts` | Alerts, newest first. Filter with `server`, `state=open` or `closed`, and continue with `before` |
| `GET` | `/api/summary` | The summary of the dashboard only |
| `POST` | `/api/predict` | Score hypothetical metrics without saving them |

`GET /health` is public. Socket.IO sends `telemetryUpdate` with the same data as `/api/dashboard`.

## Backend settings

Without Docker, put these in `backend/.env`. Docker Compose sets them from the root `.env` instead:

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | unset | Must be `production` when deployed |
| `PORT` | `5001` | HTTP port |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Dashboard address, without a trailing slash |
| `JWT_SECRET` | a local value | Random string of at least 32 characters, required in production |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` or `silent` |
| `DATABASE_URL` | unset | PostgreSQL connection string |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | unset | Alternative to `DATABASE_URL` |
| `DB_SSL` | `false` | Set to `true` if the database requires SSL |
| `REDIS_URL` | unset | Redis server for the cache and the request limits. Without it, the backend uses its own memory, which is enough for a single one |
| `SMTP_USER`, `SMTP_PASSWORD` | unset | A Gmail address and its [app password](https://myaccount.google.com/apppasswords). Without them, the site sends no emails and hides everything that needs one |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | Gmail | For any other mail server |
| `DEMO_LOGIN` | `false` | `true` lets visitors open a read-only demo account |
| `API_REQUESTS_PER_MINUTE` | `300` | Limit per user. One address may send four times as many |
| `OFFLINE_AFTER_SECONDS` | `40` | Silence before a server counts as offline |
| `OFFLINE_ALERT_AFTER_SECONDS` | `300` | Silence before that becomes an alert |
| `TELEMETRY_RETENTION_DAYS` | `30` | Older readings are deleted |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | unset | Optional Google sign-in |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL` | unset | Optional GitHub sign-in |

Tables are created and updated on startup, step by step, from the files in `backend/migrations/`. If a configured database is unreachable, the backend stops instead of losing data silently.

## Deploy

**On your own server,** one script installs everything, with HTTPS and a live demo. See the [deployment guide](docs/deploy.md).

**On hosting services,** run the `backend` and `web` containers with a PostgreSQL database, a Redis server and the settings above. The pages and the API must share one address, which nginx in the `web` container takes care of.

In production, the backend refuses to start with a missing or short `JWT_SECRET`.

Someone who signed up with a password can also use Google or GitHub with the same email address, once they have confirmed it through the link in the email. Without that proof, nobody can join an existing account.
