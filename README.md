# Sentinel AI

[![Release](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/release.yml/badge.svg)](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/release.yml)
[![Security](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/security.yml/badge.svg?branch=main)](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/security.yml)
[![Live site](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/live-site.yml/badge.svg)](https://github.com/SARTHAK-KAPOOR17/Sentinel-AI/actions/workflows/live-site.yml)

Sentinel AI watches your machines, and tells you in plain words whether they are fine, or what is wrong and what to do. A small Python agent on each machine reports its CPU, memory, disk, network and temperature. The backend stores the readings in PostgreSQL, scores each machine's risk, opens alerts, and brings every change to the open pages at once.

**[See it live](https://sentinel-sarthak.malaysiawest.cloudapp.azure.com)** and choose *Open the live demo*. It shows the server it runs on, and needs no account.

![The live page with three sample servers as racks in a dark 3D hall. The rack of db-01 glows because its memory is almost full. Beside it are its risk, the reasons, and what each fix would change.](docs/images/dashboard.webp)

## Features

- **One sentence for all servers.** It says whether everything is fine. If not, it names the most urgent problem and what to do.
- **Alerts that reach you.** One opens when the average of a minute crosses a limit, or when a machine falls silent. Serious ones are emailed, at most once an hour for the same problem, and once more when it is over.
- **Live charts** that move with each new reading, and the history of an hour, a day, a week or a month: averages, peaks, breaks and availability, also as a table.
- **A server hall in 3D.** Every rack is a real server, and its lamps are its readings. The hotter its colour, the higher its risk. It rests while nobody looks at it.
- **Replay of past problems.** Go back to any moment of the last 30 days, and watch in the hall how a problem built up, minute by minute. Sentinel writes down what happened and when, and a link leads back to that exact moment. It uses the saved readings, nothing is simulated.
- **Decisions that can be checked:** what the problem is, what causes it, and what each fix would change.
- **Practice.** Simulate a memory leak or a stuck process in the browser, without touching a server.
- **What-if test.** It works out how a server's risk score would change with more load, without touching the server.
- **Reports** about a server, as a PDF or as text.
- **Limits of your own** for each server, for example for a machine that always runs hot.
- **Survives outages.** The agent keeps up to an hour of readings while the backend is unreachable, then sends them.
- **One API key per server.** Only a hash is stored, and keys can be replaced or revoked at any time.
- **Private accounts** with email and password, Google or GitHub. Forgotten passwords can be replaced by email, and other devices signed out.
- **Works for everyone:** with the keyboard, with a screen reader and on a phone. The animations stop for people whose system asks for less motion. Automatic tests check this on every page.
- **Public demo.** An optional read-only demo lets visitors look around without an account.

![The replay of a sample server, db-01, in the middle of a memory problem. Below the hall is a line of its risk over two hours, with the alert and the chosen moment, and buttons to play it.](docs/images/replay.webp)

![Charts of the last 24 hours of a sample server: its use of CPU, memory and disk, network traffic, temperature and latency. The charts stop where the server did not report. A box beside the pointer shows the values of one moment.](docs/images/history.webp)

## Architecture

```text
Monitored machine              Backend (Node.js, Express)               Browser
+-------------------+  HTTPS   +--------------------------------+       +------------------+
| sentinel_agent.py | -------> | /ingest/telemetry (API key)    |       | React pages      |
| psutil readings   |          | validation, risk score, alerts | <---> | REST + Socket.IO |
+-------------------+          | /api, /auth (session cookie)   |       +------------------+
                               +-------+----------------+-------+
                                       |                |
                                  PostgreSQL          Redis
                             accounts, servers,     what is read often,
                             readings, alerts       request limits, live updates
```

| Folder | Contents |
| --- | --- |
| `agent/` | Python monitoring agent |
| `backend/` | Express API, Socket.IO, accounts, alerts, database access |
| `frontend/` | The pages: React, Tailwind CSS, Vite |
| `e2e/`, `load-test/` | Tests of the whole app, in real browsers and under load |
| `deploy/` | Setup of a server of your own |
| `ml/`, `datasets/` | Offline model experiments, not used by the running app |

## Run it with Docker

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose. Copy `.env.example` to `.env` and give `POSTGRES_PASSWORD` and `JWT_SECRET` a different long random value each, for example from `openssl rand -hex 32`. Then:

```bash
docker compose up --build -d
```

Open http://localhost:8080. This starts four containers:

| Container | Contents |
| --- | --- |
| `web` | nginx: serves the pages and passes API traffic to the backend. The only one reachable from outside |
| `backend` | The API, in production mode |
| `db` | PostgreSQL 17, with its data in a Docker volume |
| `cache` | Redis 8 for data that is read often, and for counting requests. The app also works without it, only slower |

`docker compose down` stops everything and keeps the data. Adding `-v` **deletes the data** too. The database password is set on the first start, so changing it in `.env` later stops the backend from connecting.

Create an account and add a server. The page then shows the commands that connect a machine, with its key filled in. Run them on the machine itself and not in a container, where the agent would report the container's view instead.

## Run it for development

You need Node.js 22 or newer and Python 3.10 or newer. You do **not** need to install PostgreSQL: without database settings, the backend runs an embedded PostgreSQL ([PGlite](https://pglite.dev)) and saves its data in `backend/.data`.

```bash
npm install
npm run install:all
npm run dev
```

Open http://localhost:5173, create an account and add a server.

### Tests

```bash
npm test
npm run test:pages
npm run load-test
```

- `npm test` starts the real backend with a temporary database, and checks the calculations of the pages. Its Redis tests need a Redis server that may be emptied, and are skipped without one: `TEST_REDIS_URL=redis://localhost:6379`.
- `npm run test:pages` starts a separate copy of the app in Docker and uses it like a person would, in Chromium and in WebKit, the engine of Safari. It signs up, connects a machine, waits for the alert and its email, and deletes the account. It also checks every page for accessibility, phone screens, jumping content and browser errors. Run `npx playwright install chromium webkit` once before, or set `TEST_BROWSER=chrome` to use the one you have.
- `npm run load-test` lets 100 users open their servers at once. The app answers about 2,850 requests per second on a laptop, 99% of them within 57 ms and none failing. The [load test report](docs/load-test.md) explains how this is measured, and what it uncovered.

GitHub Actions runs all but the load test on every pull request. It also starts the containers with the real agent, and sets the app up on clean Ubuntu machines. There it plays through an update, two broken versions, and restoring a backup. Every package and the code itself are checked for known security problems.

## The agent

### Keep the agent running

The commands on the setup page run the agent until you close the terminal. These start it with the machine.

**Windows** starts it when you sign in, without a window. In PowerShell:

```powershell
$agent = "$HOME\sentinel-agent"
$startup = [Environment]::GetFolderPath('Startup')
$link = (New-Object -ComObject WScript.Shell).CreateShortcut("$startup\Sentinel agent.lnk")
$link.TargetPath = "$agent\.venv\Scripts\pythonw.exe"
$link.Arguments = 'sentinel_agent.py'
$link.WorkingDirectory = $agent
$link.Save()
Invoke-Item "$startup\Sentinel agent.lnk"
```

To stop it, delete the shortcut and end `pythonw.exe` in the Task Manager.

**Linux** with systemd starts it with the system:

```bash
sudo tee /etc/systemd/system/sentinel-agent.service > /dev/null <<EOF
[Unit]
Description=Sentinel AI monitoring agent
Wants=network-online.target
After=network-online.target

[Service]
User=$USER
WorkingDirectory=$HOME/sentinel-agent
ExecStart=$HOME/sentinel-agent/.venv/bin/python sentinel_agent.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl enable --now sentinel-agent
```

To stop it, use `sudo systemctl disable --now sentinel-agent`.

### Settings

Set these as environment variables, or in `agent.env` beside the agent:

| Setting | Default | Purpose |
| --- | --- | --- |
| `SENTINEL_API_KEY` | required | The key shown when you add a server |
| `SENTINEL_URL` | `http://localhost:5001` | Backend address. Use HTTPS outside your own machine |
| `SENTINEL_INTERVAL` | `10` | Seconds between readings |

Windows does not show its temperature sensors to the agent, so this value is missing there.

## Risk score

![How Sentinel decided for the sample server db-01, in four steps: whether there is a problem, the points of each resource, the risk after each fix, and the advice. Beside them are the limits.](docs/images/risk.webp)

The score is a set of rules, not a trained model. Each resource scores 60 at its warning limit and 85 at its critical one. The server gets the score of the resource that is closest to trouble.

| Resource | Warning | Critical |
| --- | --- | --- |
| CPU (average of the last minute) | 75% | 90% |
| Memory | 80% | 92% |
| Disk | 80% | 92% |
| Temperature | 75 &deg;C | 88 &deg;C |

Each server can have critical limits of its own for CPU, memory and disk. A server that has been silent for 40 seconds counts as offline and gets no score.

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

The pages sign in through `/auth/signup` or `/auth/login`. Both set a session cookie that scripts on the page cannot read:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/auth/me` | The signed-in user, or `null` |
| `POST` | `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` | Links by email |
| `PATCH`, `DELETE` | `/api/account` | Change your name and whether you get alert emails, or delete your account |
| `POST` | `/api/account/password`, `/api/account/sign-out-everywhere` | Both end all other sessions |
| `GET`, `POST` | `/api/servers` | All servers with their present state and open alerts, or add one and receive its API key |
| `GET` | `/api/activity` | The last 24 hours of all servers in one small answer |
| `GET`, `PATCH`, `DELETE` | `/api/servers/:id` | Read, change or delete one server |
| `GET` | `/api/servers/:id/history?range=24h` | Averages and peaks over `1h`, `24h`, `7d` or `30d`, and the availability. `live` returns the newest readings themselves |
| `GET` | `/api/replay?from=2027-01-31T18:30:00Z` | The two hours after that moment for all servers: averages of each minute, and the alerts |
| `GET` | `/api/servers/:id/what-if?cpu=20&ram=10` | The risk score with this much more load. Nothing is stored |
| `POST` | `/api/servers/:id/rotate-key` | Replace the API key |
| `GET` | `/api/alerts` | Alerts, newest first. Filter with `server`, `state=open` or `closed`, and continue with `before` |

`GET /health` and, if the demo is on, `GET /api/demo` are public. Socket.IO sends `servers` with the whole list after a change to it, and `server` with a single one after each new reading.

## Backend settings

Without Docker, put these in `backend/.env`. Docker Compose sets them from the root `.env` instead:

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | unset | Must be `production` when deployed |
| `PORT` | `5001` | HTTP port |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Address of the site, without a trailing slash |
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

**On your own server,** one script installs everything, with HTTPS and a live demo. Tested versions then arrive by themselves, and the data is saved every night. If a new version does not work, the one before comes back. See the [deployment guide](docs/deploy.md). [Monitoring](docs/monitoring.md) explains the health checks, the log, and optional charts of the app's own speed.

**On hosting services,** run the `backend` and `web` containers with a PostgreSQL database, a Redis server and the settings above. The pages and the API must share one address, which nginx in the `web` container takes care of.

In production, the backend refuses to start with a missing or short `JWT_SECRET`.

Someone who signed up with a password can also use Google or GitHub with the same email address, once they have confirmed it through the link in the email. Without that proof, nobody can join an existing account.
