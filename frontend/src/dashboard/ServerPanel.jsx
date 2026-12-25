import Button, { linkClass } from '../components/Button.jsx';
import Panel, { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { formatClock, formatDuration, formatRecent, formatValue } from '../lib/format.js';
import { healthOf } from '../lib/summary.js';
import { useNow } from '../lib/useNow.js';
import { toneOfReading } from '../lib/words.js';
import History from './History.jsx';
import WhatIf from './WhatIf.jsx';

const HOUR = 3_600_000;
const TONES = { quiet: '', warn: 'text-warn', bad: 'text-bad' };

function Health({ server }) {
  const health = healthOf(server);
  return (
    <div className={`p-4 ${boxClass}`}>
      <p className="flex justify-between font-bold"><span className="text-muted">Health score</span> <span className="tabular-nums">{formatValue(health, 'percent')}</span></p>
      <div className="my-2.5 h-2.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        {/* The colours stay in place, so a short bar is red, and only a full one is green. */}
        <div className="h-full bg-linear-to-r from-red-500 via-amber-500 to-emerald-500 transition-[clip-path] duration-1000 ease-out" style={{ clipPath: `inset(0 ${100 - (health ?? 0)}% 0 0 round 99px)` }} />
      </div>
      <p><strong>{server.cause}.</strong> {server.recommendation}</p>
    </div>
  );
}

function Details({ server }) {
  const now = useNow();
  const isOffline = server.status === 'Offline';
  const toneOf = (name) => TONES[toneOfReading(server.factors.find(({ key }) => key === name) ?? {})];
  const details = [
    ['CPU', formatValue(server.cpu, 'percent'), toneOf('cpu')],
    ['Memory', formatValue(server.ram, 'percent'), toneOf('ram')],
    ['Disk', formatValue(server.disk, 'percent'), toneOf('disk')],
    ['Temperature', formatValue(server.temperature, 'degrees'), toneOf('temperature')],
    ['Network', formatValue(server.network, 'speed')],
    ['Latency to Sentinel', formatValue(server.latency, 'milliseconds')],
    ['Processes', formatValue(server.processes, 'number')],
    ['Uptime', Number.isFinite(server.uptimeHours) && !isOffline ? formatDuration(server.uptimeHours * HOUR) : '–'],
    ['Last seen', formatRecent(server.lastSeen, now, formatClock)],
    ['Host', server.hostname ?? '–'],
    ['System', server.os ?? '–'],
    ['Role', `${server.role}, ${server.environment}`]
  ];
  return (
    <>
      {isOffline ? <p className="mt-4 text-muted">These are its last values, from {formatRecent(server.lastSeen, now)}:</p> : null}
      <dl aria-label={isOffline ? 'Last values' : 'Present values'} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {details.map(([label, value, tone = '']) => (
          <div key={label} className={`px-4 py-3.5 sm:px-4.5 sm:py-5 ${boxClass}`}>
            <dt className="text-sm font-bold text-muted">{label}</dt>
            <dd className={`mt-1 font-bold wrap-anywhere tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

// Everything about the server that is chosen in the fleet below.
export default function ServerPanel({ server, hasOthers, canChange, onOpen, ref }) {
  const isPending = server.status === 'Pending';
  return (
    <Panel ref={ref} tabIndex={-1} eyebrow="Selected server" title={server.name} className="scroll-mt-4 animate-rise"
      aside={
        <div className="flex items-center gap-4">
          {hasOthers ? <a href="#fleet" className={linkClass}>Other servers</a> : null}
          <Pill state={server.status} />
        </div>
      }
    >
      {isPending ? (
        <div className={`flex flex-wrap items-center justify-between gap-4 p-4 ${boxClass}`}>
          <p><strong>Waiting for the first reading.</strong> It arrives a few seconds after the agent has started on the machine.</p>
          {canChange ? <Button look="primary" onClick={() => onOpen('key')}>Show the setup commands</Button> : null}
        </div>
      ) : (
        <>
          <Health server={server} />
          <Details server={server} />
          {server.status === 'Offline' ? null : <WhatIf key={server.id} server={server} />}
          <History server={server} />
        </>
      )}
      {canChange ? (
        <div className="mt-5 flex flex-wrap gap-3">
          <Button look="panel" onClick={() => onOpen('edit')}>Change settings</Button>
          {isPending ? null : <Button look="panel" onClick={() => onOpen('key')}>Replace API key</Button>}
          <Button look="danger" onClick={() => onOpen('delete')}>Delete server</Button>
        </div>
      ) : null}
    </Panel>
  );
}
