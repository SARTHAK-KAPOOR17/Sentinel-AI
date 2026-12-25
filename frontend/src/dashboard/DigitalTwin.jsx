import Glide from '../components/Glide.jsx';
import Panel from '../components/Panel.jsx';
import { formatDuration, formatValue } from '../lib/format.js';
import { RESOURCES } from '../lib/measures.js';
import { healthOf } from '../lib/summary.js';

const HOUR = 3_600_000;
const LOOKS = {
  Healthy: { light: 'bg-emerald-300', glow: 'from-emerald-400/70 via-cyan-400/35' },
  Warning: { light: 'bg-amber-300', glow: 'from-amber-400/70 via-orange-400/35' },
  Critical: { light: 'bg-rose-300', glow: 'from-rose-500/75 via-orange-500/35' },
  Offline: { light: 'bg-slate-400', glow: 'from-slate-500/40 via-slate-500/20' }
};
const DOTS = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * 2 * Math.PI;
  return { left: `calc(50% + ${Math.cos(angle) * 4.4}rem)`, top: `calc(50% + ${Math.sin(angle) * 4.4}rem)`, animationDelay: `${index * -0.37}s` };
});
const percent = (value) => formatValue(value, 'percent');

// Three rings that fill up with the use of CPU, memory and disk, around the health.
function Rings({ server }) {
  const { glow } = LOOKS[server.status];
  return (
    <div className="relative grid min-h-90 content-center justify-items-center gap-5 overflow-hidden rounded-3xl border border-cyan-300/10 bg-slate-950/75 py-5">
      <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,rgb(34_211_238/0.05)_0_1px,transparent_1px_12px)]" />
      <div className="relative size-64 2xl:size-72">
        <div className={`absolute -inset-8 animate-breathe rounded-full bg-radial to-transparent to-70% ${glow}`} />
        <div className="absolute inset-0 animate-turn rounded-full border border-dashed border-fuchsia-300/40" />
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90 fill-none" strokeWidth="6" strokeLinecap="round" aria-hidden="true">
          {RESOURCES.map(({ name, color }, index) => (
            <g key={name} className={color}>
              <circle cx="100" cy="100" r={90 - 11 * index} className="stroke-slate-950/60" />
              <circle cx="100" cy="100" r={90 - 11 * index} pathLength="100" stroke="currentColor" className="transition-[stroke-dasharray] duration-1000 ease-out" style={{ strokeDasharray: `${server[name] ?? 0} 100` }} />
            </g>
          ))}
        </svg>
        {DOTS.map((dot) => <span key={dot.animationDelay} className="absolute -m-[3px] size-1.5 animate-twinkle rounded-full bg-cyan-200" style={dot} />)}
        <p className="absolute inset-0 m-auto grid size-26 content-center rounded-full border border-cyan-200/60 bg-slate-950/70 text-center">
          <strong className="text-2xl leading-tight tabular-nums"><Glide value={healthOf(server)} format={percent} /></strong>
          <span className="text-sm text-slate-300">health</span>
        </p>
      </div>
      <ul className="relative flex flex-wrap justify-center gap-x-4 px-2 text-sm text-slate-200">
        {RESOURCES.map(({ name, label, color }) => (
          <li key={name} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-full bg-current ${color}`} />
            {label} <span className="tabular-nums">{percent(server[name])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DigitalTwin({ server }) {
  const isOffline = server.status === 'Offline';
  const facts = [
    ['Risk score', server.risk === null ? '–' : `${server.risk} / 100`],
    ['Current state', server.cause],
    ['Recommended action', server.recommendation],
    ['Uptime', Number.isFinite(server.uptimeHours) && !isOffline ? formatDuration(server.uptimeHours * HOUR) : '–']
  ];
  return (
    <Panel
      look="lit"
      eyebrow="Digital twin"
      title={server.name}
      className="reveal flex flex-col"
      aside={
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-xs tracking-[0.2em] uppercase">
          <span className={`size-2 rounded-full ${LOOKS[server.status].light}`} />
          {server.status}
        </span>
      }
    >
      <div className="grid flex-1 gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Rings server={server} />
        <dl className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-1">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-3xl border border-cyan-300/10 bg-slate-950/70 px-4 py-3">
              <dt className="caption text-sm">{label}</dt>
              <dd className="mt-1.5 text-lg leading-snug font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}
