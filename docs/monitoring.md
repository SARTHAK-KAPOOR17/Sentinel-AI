# See how the app itself is doing

Sentinel AI watches your servers. This page is about watching Sentinel AI: is it up, is it fast, and what went wrong?

## Is it up?

| Address | Says |
| --- | --- |
| `/health` | The process runs, and which version it is |
| `/health/ready` | It can do its work: the database answers, whether the cache does, and when the data was last saved |

If the process crashes, Docker starts it again. GitHub [looks at the live site](../.github/workflows/live-site.yml) every hour from outside, and sends an email when something is wrong.

## What went wrong?

The backend writes one line of JSON for each event. Every request has an ID, which the answer carries too, in the header `X-Request-Id`. With it, you find everything that belongs to one request:

```bash
docker compose logs backend | grep a125f2800b8be2180ebb8810368549bb
```

Passwords, cookies and API keys never reach the log. During development, it also shows the emails that would be sent.

## Is it fast?

The backend counts and measures its own work, in the format of [Prometheus](https://prometheus.io). To collect these numbers and see them as charts in [Grafana](https://grafana.com/oss/grafana/), start the app with a second file:

```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up --build -d
```

Open http://localhost:3000. Nothing needs to be set up:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/monitoring-dark.webp">
  <img alt="Charts of the app's own work: requests per second, time to answer, failures, share of answers from the cache, database queries and the slowest parts of the API." src="images/monitoring-light.webp">
</picture>

| Metric | Answers the question |
| --- | --- |
| `http_request_duration_seconds` | How many requests come in, how long do they take, and how many fail? By address and status |
| `database_query_duration_seconds` | How much work does the database have, and how slow is it? |
| `cache_lookups_total` | How often did the cache save a query? |
| `readings_received_total` | Do the agents still report? |
| `live_connections` | How many pages receive live updates? |
| `process_*`, `nodejs_*` | Memory, processor and the delay of the event loop |

The numbers stay inside the Docker network: nginx does not pass `/metrics` on, and the charts are only reachable from the computer itself. Prometheus keeps them for 15 days.

Both programs together need about 300 MB of memory. The live site runs on a machine with less than 1 GB, so it goes without them. There, the health checks and the log have to do.
