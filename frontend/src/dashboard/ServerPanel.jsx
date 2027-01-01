import { useMemo } from 'react';
import Button from '../components/Button.jsx';
import Panel, { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { formatClock, formatDuration, formatRecent, formatValue } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { toneOfReading } from '../lib/words.js';
import { useHistory } from '../queries.js';
import History from './History.jsx';
import WhatIf from './WhatIf.jsx';

const HOUR = 3_600_000;
const TONES = { quiet: '', warn: 'text-warn', bad: 'text-bad' };
const MEASURED = [
  ['cpu', 'CPU', 'percent', 100],
  ['ram', 'Memory', 'percent', 100],
  ['disk', 'Disk', 'percent', 100],
  ['temperature', 'Temperature', 'degrees', 100],
  ['network', 'Network', 'speed'],
  ['latency', 'Latency to Sentinel', 'milliseconds'],
  ['processes', 'Processes', 'number']
];

// The last hour of one reading, and between which values it was.
function Recent({ points, name, unit, full }) {
  const values = points.map((point) => point[name]);
  const known = values.filter(Number.isFinite);
  if (known.length < 2) return <span className="mt-3 block h-16 border-b border-line" />;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  const top = full ?? high * 1.25;
  const line = values.map((value, at) => (Number.isFinite(value) ? `${at && Number.isFinite(values[at - 1]) ? 'L' : 'M'}${at} ${100 - (value / (top || 1)) * 100}` : '')).join('');
  const [from, to] = [formatValue(low, unit), formatValue(high, unit)];
  return (
    <>
      <svg viewBox={`0 0 ${values.length - 1} 100`} preserveAspectRatio="none" className="mt-3 block h-10 w-full overflow-visible border-b border-line" aria-hidden="true">
        <path d={line} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" className="stroke-series" />
      </svg>
      <span className="mt-1 block text-[0.9375rem] text-muted">{from === to ? 'steady' : `${from} to ${to}`}</span>
    </>
  );
}

function Readings({ server }) {
  const { data } = useHistory(server.id, '1h');
  const points = useMemo(() => data?.points ?? [], [data]);
  const toneOf = (name) => TONES[toneOfReading(server.factors.find(({ key }) => key === name) ?? {})];
  const isOffline = server.status === 'Offline';
  return (
    <dl aria-label={isOffline ? 'Last values' : 'Present values'} className="grid grid-cols-2 gap-x-8 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
      {MEASURED.map(([name, label, unit, full]) => (
        <div key={name} className="min-w-0">
          <dt className="text-muted">{label}</dt>
          <dd><strong className={`text-[1.625rem] leading-tight font-bold ${toneOf(name)}`}>{formatValue(server[name], unit)}</strong><Recent points={points} name={name} unit={unit} full={full} /></dd>
        </div>
      ))}
      <div>
        <dt className="text-muted">Uptime</dt>
        <dd><strong className="text-[1.625rem] leading-tight font-bold">{Number.isFinite(server.uptimeHours) && !isOffline ? formatDuration(server.uptimeHours * HOUR) : '–'}</strong></dd>
      </div>
    </dl>
  );
}

function About({ server }) {
  const now = useNow();
  const facts = [['Last seen', formatRecent(server.lastSeen, now, formatClock)], ['Host', server.hostname ?? '–'], ['System', server.os ?? '–'], ['Role', `${server.role}, ${server.environment}`]];
  return (
    <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-2 border-y border-line py-3">
      {facts.map(([label, value]) => <div key={label} className="flex gap-2"><dt className="text-muted">{label}</dt><dd className="font-medium wrap-anywhere">{value}</dd></div>)}
    </dl>
  );
}

// Everything about the server that is chosen in the fleet.
export default function ServerPanel({ server, canChange, onOpen }) {
  const now = useNow();
  const isPending = server.status === 'Pending';
  return (
    <Panel kind="Selected server" title={isPending ? server.name : `Readings from ${server.name}`} aside={<Pill state={server.status} />}>
      {isPending ? (
        <div className={`flex flex-wrap items-center justify-between gap-4 p-5 ${boxClass}`}>
          <p><strong>Waiting for the first reading.</strong> It arrives a few seconds after the agent has started on the machine.</p>
          {canChange ? <Button look="primary" onClick={() => onOpen('key')}>Show the setup commands</Button> : null}
        </div>
      ) : (
        <>
          <p className="mb-7 max-w-[62ch] text-muted"><strong className="text-ink">{server.cause}.</strong> {server.recommendation}{server.status === 'Offline' ? ` These are its last values, from ${formatRecent(server.lastSeen, now)}:` : ''}</p>
          <Readings server={server} />
          <About server={server} />
          <History server={server} />
          {server.status === 'Offline' ? null : <WhatIf key={server.id} server={server} />}
        </>
      )}
      {canChange ? (
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={() => onOpen('edit')}>Change settings</Button>
          {isPending ? null : <Button onClick={() => onOpen('key')}>Replace API key</Button>}
          <Button look="danger" onClick={() => onOpen('delete')}>Delete server</Button>
        </div>
      ) : null}
    </Panel>
  );
}
