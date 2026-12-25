import { useMemo } from 'react';
import Glide from '../components/Glide.jsx';
import Panel, { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import Scene from '../components/Scene.jsx';
import { formatValue } from '../lib/format.js';
import { createCore } from '../scenes/core.js';

// The higher the risk, the warmer the colour and the faster it turns.
const STATES = {
  Healthy: { label: 'stable', state: 'healthy', color: '#22d3ee', pace: 0.35 },
  Warning: { label: 'elevated', state: 'warning', color: '#fbbf24', pace: 0.6 },
  Critical: { label: 'critical', state: 'critical', color: '#fb7185', pace: 0.95 },
  Offline: { label: 'offline', state: 'offline', color: '#94a3b8', pace: 0.12 }
};
const number = (value) => formatValue(value, 'number');

export default function RiskCore({ server }) {
  const { label, state, color, pace } = STATES[server.status];
  const draw = useMemo(() => createCore({ color, pace }), [color, pace]);
  return (
    <Panel eyebrow="Risk core" title="Current risk" aside={<Pill state={state}>{label}</Pill>} className="reveal flex flex-col">
      <div className="relative min-h-90 flex-1 overflow-hidden rounded-3xl border border-line bg-linear-135 from-inset to-night">
        <Scene draw={draw} className="absolute inset-0" />
        <p className="absolute bottom-4 left-4 rounded-2xl border border-cyan-300/25 bg-slate-950/80 px-4 py-2.5">
          <span className="block text-sm font-bold text-accent">Risk score</span>
          <strong className="text-2xl leading-tight tabular-nums"><Glide value={server.risk} format={number} /></strong>
        </p>
      </div>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {[['Server', server.name], ['State', server.cause]].map(([title, value]) => (
          <div key={title} className={`px-4 py-3 ${boxClass}`}>
            <dt className="text-sm font-bold text-accent">{title}</dt>
            <dd className="mt-0.5 font-bold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
