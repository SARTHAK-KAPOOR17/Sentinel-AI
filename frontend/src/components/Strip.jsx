import { useMemo } from 'react';
import { describeStrip, drawBars } from '../lib/plot.js';

const COLORS = ['fill-slate-500', 'fill-amber-600', 'fill-red-600'];

// The CPU use of one server over the last 24 hours. Times with a problem are coloured,
// whatever caused it, and times without readings stay empty.
export default function Strip({ activity, serverId, className }) {
  const { cpu, level } = activity.servers[serverId] ?? { cpu: [], level: [] };
  const shapes = useMemo(
    () => COLORS.map((_, wanted) => ({
      bars: drawBars(cpu.map((value, step) => (level[step] === wanted ? value : null))),
      background: wanted ? drawBars(level.map((value) => (value === wanted ? 100 : null))) : ''
    })),
    [cpu, level]
  );
  if (!cpu.length) return null;
  return (
    <svg viewBox={`0 0 ${cpu.length} 100`} preserveAspectRatio="none" role="img" aria-label={describeStrip({ cpu, level }, activity.start, activity.stepSeconds)} className={className}>
      {shapes.map(({ bars, background }, index) => (
        <g key={COLORS[index]} className={COLORS[index]}>
          <path d={background} opacity="0.25" />
          <path d={bars} />
        </g>
      ))}
    </svg>
  );
}
