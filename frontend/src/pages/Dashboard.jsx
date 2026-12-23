import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import AddServerPanel, { ServerKeyPanel } from '../components/AddServerPanel.jsx';
import AnimatedBackground from '../components/AnimatedBackground.jsx';
import DigitalTwinCard from '../components/DigitalTwinCard.jsx';
import FloatingAICore from '../components/FloatingAICore.jsx';
import IncidentReportGenerator from '../components/IncidentReportGenerator.jsx';
import LiveThinkingConsole from '../components/LiveThinkingConsole.jsx';
import ThreatRadarPanel from '../components/ThreatRadarPanel.jsx';
import { useAuth } from '../hooks/useAuth';
import { getStoredToken } from '../services/authService.js';
import { API_ORIGIN } from '../services/apiOrigin.js';
import { fetchDashboard, removeServer, replaceServerKey, scoreScenario } from '../services/serverService.js';
import { formatMetric, formatTime, statusClass } from '../utils/format.js';
import { buildServerPdfReport } from '../utils/pdfReport.js';

const EMPTY_DASHBOARD = { servers: [], alerts: [], summary: null };
const NO_BOOST = { cpu: 0, ram: 0 };
const AXIS = { tick: { fill: '#94a3b8' }, axisLine: false, tickLine: false };
const TOOLTIP = {
  contentStyle: { background: '#0f172a', border: '1px solid rgba(148,163,184,0.16)', borderRadius: 12, color: '#f8fafc' },
  itemStyle: { color: '#f8fafc' },
  labelStyle: { color: '#94a3b8' }
};

function average(servers, key) {
  const values = servers.filter((server) => server.status !== 'Offline').map((server) => server[key]).filter(Number.isFinite);
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function HistoryChart({ title, data, series, unit, domain }) {
  return (
    <article className="chart-panel">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
          <XAxis dataKey="time" tickFormatter={formatTime} minTickGap={40} {...AXIS} />
          <YAxis domain={domain} {...AXIS} />
          <Tooltip labelFormatter={formatTime} formatter={(value) => formatMetric(value, unit)} {...TOOLTIP} />
          <Legend wrapperStyle={{ color: '#f8fafc' }} />
          {series.map(({ key, name, color }) => (
            <Line key={key} type="monotone" dataKey={key} name={name} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </article>
  );
}

function WhatIfPanel({ server }) {
  const [boost, setBoost] = useState(NO_BOOST);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const projected = {
    cpu: Math.min(100, server.cpu + boost.cpu),
    ram: Math.min(100, server.ram + boost.ram),
    disk: server.disk,
    temperature: server.temperature
  };

  const run = async () => {
    setError('');
    try {
      setResult(await scoreScenario(projected));
    } catch (err) {
      setResult(null);
      setError(err.message);
    }
  };

  return (
    <div className="prediction-lab">
      <div className="prediction-lab-head">
        <div>
          <span>What-if test</span>
          <strong>How would extra load change the risk score?</strong>
          <p>This does not affect the server or its saved data.</p>
        </div>
        <button type="button" onClick={run}>Calculate</button>
      </div>
      <div className="scenario-grid what-if-grid">
        {[['cpu', 'Extra CPU'], ['ram', 'Extra RAM']].map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="range"
              min="0"
              max="60"
              value={boost[key]}
              onChange={(event) => {
                setBoost((current) => ({ ...current, [key]: Number(event.target.value) }));
                setResult(null);
              }}
            />
            <strong>+{boost[key]}% (total {formatMetric(projected[key], '%')})</strong>
          </label>
        ))}
      </div>
      {result ? (
        <div className="projected-grid">
          <span>Risk {result.risk} / 100</span>
          <span>{result.status}</span>
          <span>{result.cause}</span>
        </div>
      ) : null}
      {error ? <p className="danger-label" role="alert">{error}</p> : null}
    </div>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const isDemo = user?.role === 'demo';
  const navigate = useNavigate();
  const [{ servers, alerts, summary }, setDashboard] = useState(EMPTY_DASHBOARD);
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [issuedKey, setIssuedKey] = useState(null);

  useEffect(() => {
    let ignore = false;
    const show = (data) => {
      if (ignore) return;
      setDashboard(data);
      setLoading(false);
      setError('');
    };

    fetchDashboard().then(show).catch((err) => {
      if (ignore) return;
      setError(err.message || 'Unable to load dashboard');
      setLoading(false);
    });

    const socket = io(API_ORIGIN, {
      auth: { token: getStoredToken() },
      withCredentials: true,
      transports: ['websocket', 'polling']
    });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => {
      setConnected(false);
      if (err.message?.toLowerCase().includes('unauthorized')) {
        setError('Your session expired. Sign out and sign in again.');
      }
    });
    socket.on('telemetryUpdate', show);

    return () => {
      ignore = true;
      socket.disconnect();
    };
  }, []);

  const active = servers.find((server) => server.id === selectedId) || servers[0];
  const hasData = Boolean(active?.history.length);

  const filteredServers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return servers.filter((server) =>
      [server.name, server.role, server.environment, server.status, server.hostname]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [servers, search]);

  const highestRisk = useMemo(
    () => servers.filter((server) => server.risk !== null).sort((a, b) => b.risk - a.risk)[0],
    [servers]
  );

  const handleAdded = (issued) => {
    setAdding(false);
    setIssuedKey(issued);
    setSelectedId(issued.id);
  };

  const handleReplaceKey = async () => {
    if (!window.confirm(`Replace the API key for ${active.name}? Its agent stops reporting until you give it the new key.`)) return;
    try {
      const { apiKey } = await replaceServerKey(active.id);
      setIssuedKey({ id: active.id, name: active.name, apiKey });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async () => {
    if (!window.confirm(`Delete ${active.name} and all of its history? This cannot be undone.`)) return;
    try {
      await removeServer(active.id);
      setIssuedKey((current) => (current?.id === active.id ? null : current));
      setDashboard(await fetchDashboard());
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownloadReport = () => {
    const url = URL.createObjectURL(buildServerPdfReport({ server: active, summary, alerts }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${active.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-server-report.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const metricCards = [
    ['Healthy', summary?.healthy ?? '–', 'healthy'],
    ['Warning', summary?.warning ?? '–', 'warning'],
    ['Critical', summary?.critical ?? '–', 'critical'],
    ['Offline', summary?.offline ?? '–', ''],
    ['Average health', formatMetric(summary?.averageHealth, '%'), ''],
    ['Average CPU', formatMetric(average(servers, 'cpu'), '%'), ''],
    ['Average RAM', formatMetric(average(servers, 'ram'), '%'), ''],
    ['Highest risk', formatMetric(highestRisk?.risk), '']
  ];

  return (
    <>
      <AnimatedBackground />
      <motion.div className="app-shell" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, ease: 'easeOut' }}>
        <header className="topbar">
          <div>
            <p className="eyebrow">Sentinel AI Command Center</p>
            <h1>Server health, live</h1>
            <p className="hero-copy">
              {isDemo
                ? 'You are viewing the read-only demo. Create an account to monitor your own servers.'
                : 'Real readings from your machines, scored for risk, with alerts when something needs attention.'}
            </p>
          </div>
          <div className="topbar-actions">
            <div className={`connection ${connected ? 'online' : ''}`}>
              <span />
              {connected ? 'Live' : 'Disconnected'}
            </div>
            {isDemo ? null : <button type="button" className="report-button" onClick={() => setAdding(true)}>Add server</button>}
            <button type="button" className="report-button" onClick={handleDownloadReport} disabled={!hasData}>Download PDF report</button>
            <button type="button" className="logout-button" onClick={handleLogout}>Sign out</button>
          </div>
        </header>

        {error ? <div className="error-banner" role="alert">{error}</div> : null}
        {loading ? <p className="muted">Loading servers...</p> : null}
        {issuedKey ? <ServerKeyPanel issued={issuedKey} onClose={() => setIssuedKey(null)} /> : null}
        {isDemo && !loading && !error && !servers.length ? <p className="muted">No demo servers are connected yet.</p> : null}
        {!isDemo && (adding || (!loading && !error && !servers.length && !issuedKey)) ? (
          <AddServerPanel onAdded={handleAdded} onCancel={servers.length ? () => setAdding(false) : null} />
        ) : null}

        {active ? (
          <>
            <section className="overview-grid">
              {metricCards.map(([label, value, tone]) => (
                <article key={label} className={`metric-card ${tone}`}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </section>

            <section className="workspace-grid">
              <div className="asset-column">
                <section className="surface active-asset-panel">
                  <div className="section-title">
                    <div>
                      <p className="eyebrow">Selected server</p>
                      <h2>{active.name}</h2>
                    </div>
                    <span className={`pill ${statusClass(active.status)}`}>{active.status}</span>
                  </div>

                  <div className="health-meter">
                    <div>
                      <span>Health score</span>
                      <strong>{formatMetric(active.healthScore, '%')}</strong>
                    </div>
                    <div className="meter-track">
                      <span style={{ width: `${active.healthScore ?? 0}%` }} />
                    </div>
                    <p className="asset-advice"><strong>{active.cause}.</strong> {active.recommendation}</p>
                  </div>

                  <div className="detail-grid">
                    {[
                      ['CPU', formatMetric(active.cpu, '%')],
                      ['RAM', formatMetric(active.ram, '%')],
                      ['Disk', formatMetric(active.disk, '%')],
                      ['Temperature', formatMetric(active.temperature, ' C')],
                      ['Network', formatMetric(active.network, ' KB/s')],
                      ['Latency to backend', formatMetric(active.latency, ' ms')],
                      ['Processes', formatMetric(active.processes)],
                      ['Uptime', formatMetric(active.uptimeHours, ' h')],
                      ['Last seen', formatTime(active.lastSeen)],
                      ['Host', active.hostname || '–'],
                      ['System', active.os || '–'],
                      ['Role', `${active.role}, ${active.environment}`]
                    ].map(([label, value]) => (
                      <div key={label} className="detail-item"><span>{label}</span><strong>{value}</strong></div>
                    ))}
                  </div>

                  {hasData ? (
                    <>
                      <WhatIfPanel key={active.id} server={active} />
                      <div className="chart-grid">
                        <HistoryChart
                          title="Resource use"
                          data={active.history}
                          unit="%"
                          domain={[0, 100]}
                          series={[
                            { key: 'cpu', name: 'CPU', color: '#5b9dfc' },
                            { key: 'ram', name: 'RAM', color: '#2dd4bf' },
                            { key: 'disk', name: 'Disk', color: '#f97316' }
                          ]}
                        />
                        <HistoryChart
                          title="Network traffic"
                          data={active.history}
                          unit=" KB/s"
                          series={[{ key: 'network', name: 'Network', color: '#a78bfa' }]}
                        />
                      </div>
                    </>
                  ) : null}

                  {isDemo ? null : <div className="server-actions">
                    <button type="button" onClick={handleReplaceKey}>Replace API key</button>
                    <button type="button" className="danger" onClick={handleRemove}>Delete server</button>
                  </div>}
                </section>
              </div>

              <div className="fleet-column">
                <aside className="surface fleet-panel">
                  <div className="section-title">
                    <div>
                      <p className="eyebrow">Your servers</p>
                      <h2>Server fleet</h2>
                    </div>
                    <strong>{filteredServers.length}/{servers.length}</strong>
                  </div>
                  <label className="fleet-search">
                    Search
                    <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, role, environment, status" />
                  </label>
                  <div className="server-list">
                    {!filteredServers.length ? <p className="muted">No server matches your search.</p> : null}
                    {filteredServers.map((server) => (
                      <button
                        key={server.id}
                        type="button"
                        className={`server-tile ${active.id === server.id ? 'active' : ''}`}
                        onClick={() => setSelectedId(server.id)}
                      >
                        <span className="server-name">{server.name}</span>
                        <span className={`pill ${statusClass(server.status)}`}>{server.status}</span>
                        <span className="mini-metrics">
                          <span>CPU {formatMetric(server.cpu, '%')}</span>
                          <span>RAM {formatMetric(server.ram, '%')}</span>
                          <span>Health {formatMetric(server.healthScore, '%')}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>

                <article className="surface">
                  <div className="section-title compact">
                    <h3>Active alerts</h3>
                    <strong>{alerts.length}</strong>
                  </div>
                  <div className="stack-list">
                    {alerts.length ? alerts.map((alert) => (
                      <div key={alert.id} className="alert-item">
                        <div>
                          <strong>{alert.server}</strong>
                          <p>{alert.message}</p>
                          <span>{alert.detail}</span>
                        </div>
                        <span className={`pill ${alert.level}`}>{alert.level}</span>
                      </div>
                    )) : <p className="muted">No active alerts.</p>}
                  </div>
                </article>
              </div>
            </section>

            {hasData ? (
              <>
                <section className="command-center-grid">
                  <LiveThinkingConsole activeServer={active} />
                  <ThreatRadarPanel server={active} alerts={alerts} />
                </section>
                <div className="dashboard-hero-grid">
                  <DigitalTwinCard activeServer={active} />
                  <FloatingAICore activeServer={active} threatScore={active.risk ?? 0} />
                </div>
              </>
            ) : null}

            <section className="bottom-grid">
              <article className="surface">
                <div className="section-title compact">
                  <h3>Fleet comparison</h3>
                  <strong>{servers.length} {servers.length === 1 ? 'server' : 'servers'}</strong>
                </div>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={servers} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" {...AXIS} />
                    <YAxis domain={[0, 100]} {...AXIS} />
                    <Tooltip formatter={(value) => formatMetric(value, '%')} {...TOOLTIP} />
                    <Legend wrapperStyle={{ color: '#f8fafc' }} />
                    <Bar dataKey="cpu" name="CPU" fill="#60a5fa" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="ram" name="RAM" fill="#2dd4bf" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="disk" name="Disk" fill="#f97316" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </article>
              <IncidentReportGenerator activeServer={hasData ? active : null} summary={summary} alerts={alerts} operator={user?.name} />
            </section>
          </>
        ) : null}
      </motion.div>
    </>
  );
}
