import client from 'prom-client';

// Numbers about the running backend, in the format Prometheus reads. nginx does
// not pass /metrics on, so they can only be read from inside the Docker network.
client.collectDefaultMetrics();

export const requestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time to answer a request',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]
});

export const queryDuration = new client.Histogram({
  name: 'database_query_duration_seconds',
  help: 'Time for one database query',
  buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 1, 5]
});

export const cacheLookups = new client.Counter({
  name: 'cache_lookups_total',
  help: 'Lookups in the cache, by whether the value was there',
  labelNames: ['result']
});

export const readingsReceived = new client.Counter({
  name: 'readings_received_total',
  help: 'Readings accepted from agents'
});

export const liveConnections = new client.Gauge({
  name: 'live_connections',
  help: 'Dashboards that are open right now'
});

export async function sendMetrics(_req, res) {
  res.type(client.register.contentType).send(await client.register.metrics());
}
