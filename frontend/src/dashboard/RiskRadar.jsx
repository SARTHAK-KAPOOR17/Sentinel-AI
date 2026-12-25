import { useState } from 'react';
import { Link } from 'react-router';
import { Bar } from '../components/Bars.jsx';
import Chart from '../components/Chart.jsx';
import Glide from '../components/Glide.jsx';
import Panel from '../components/Panel.jsx';
import { formatValue } from '../lib/format.js';
import { RESOURCES } from '../lib/measures.js';
import { useHistory } from '../queries.js';

const PULSE = [{ name: 'cpu', label: 'CPU', color: 'text-cyan-400' }];
const SHOWN_ALERTS = 4;
// Side by side, unless the window leaves too little room for both.
const HALF = 'lg:max-xl:col-span-2';
const number = (value) => formatValue(value, 'number');

function Box({ title, note, width = '', children }) {
  return (
    <div className={`min-w-0 rounded-3xl border border-cyan-300/15 bg-slate-950/70 p-4 ${width}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="caption text-sm">{title}</h3>
        {note ? <span className="text-sm text-muted">{note}</span> : null}
      </div>
      {children}
    </div>
  );
}

function CpuPulse({ server }) {
  const [hover, setHover] = useState(null);
  const { data: history } = useHistory(server.id, 'live');
  return (
    <Box title="CPU pulse" note={server.status === 'Offline' ? 'Before it stopped' : 'Now'} width="sm:col-span-2">
      <p className="mt-1 mb-4 text-muted">CPU use over the latest readings</p>
      <div className="min-h-48">
        {history ? <Chart title="CPU pulse" series={PULSE} unit="percent" history={history} hover={hover} onHover={setHover} height="h-36" /> : null}
      </div>
    </Box>
  );
}

function ResourceLoad({ server }) {
  return (
    <Box title="Resource load" note={server.status === 'Offline' ? 'Last values' : 'Live'} width={HALF}>
      <ul className="mt-4 grid grid-cols-3 gap-3 text-center">
        {RESOURCES.map(({ name, label }) => (
          <li key={name}>
            <span className="block h-28 border-b border-slate-700" aria-hidden="true"><Bar value={server[name]} color="text-violet-500" /></span>
            <span className="mt-1.5 block text-sm text-muted">{label}</span>
            <strong className="tabular-nums">{formatValue(server[name], 'percent')}</strong>
          </li>
        ))}
      </ul>
    </Box>
  );
}

export default function RiskRadar({ server, servers }) {
  const alerts = servers.flatMap(({ id, name, alerts: own }) => own.map((alert) => ({ ...alert, serverId: id, name })));
  return (
    <Panel
      look="lit"
      eyebrow="Live overview"
      title="Risk radar"
      aside={<span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-100 uppercase">Real-time</span>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Box title="Risk score">
          <p className="mt-2 text-3xl font-semibold tabular-nums"><Glide value={server.risk} format={number} /></p>
          <p className="mt-1 text-muted">Out of 100, from the most stressed resource</p>
        </Box>
        <Box title="Active alerts">
          <p className="mt-2 text-3xl font-semibold tabular-nums">{alerts.length}</p>
          <p className="mt-1 text-muted">Across all your servers</p>
        </Box>
        <CpuPulse server={server} />
        <ResourceLoad server={server} />
        <Box title="Needs attention" width={HALF}>
          {alerts.length ? (
            <ul className="mt-4 space-y-2.5">
              {alerts.slice(0, SHOWN_ALERTS).map(({ id, serverId, name, message }) => (
                <li key={id} className="rounded-2xl border border-white/8 bg-slate-950/55 px-3 py-2">
                  <Link to={`/servers/${serverId}`} className="hover:underline">{name}</Link>
                  <p className="text-sm text-muted">{message}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-4 text-muted">Nothing right now.</p>}
        </Box>
      </div>
    </Panel>
  );
}
