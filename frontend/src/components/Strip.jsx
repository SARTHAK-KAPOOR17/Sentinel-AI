import { useMemo } from 'react';
import { describeStrip, drawBars, findTimeMarks } from '../lib/plot.js';
import { formatTime } from '../lib/format.js';
import TimeAxis from './TimeAxis.jsx';

const COLORS = ['fill-strip', 'fill-warn', 'fill-bad'];

// Calls onHover with the step of a chart under the pointer, and with null at the end.
export function followPointer(steps, onHover) {
  const find = ({ clientX, currentTarget }) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    onHover(Math.min(steps - 1, Math.max(0, Math.floor(((clientX - left) / width) * steps))));
  };
  return { onPointerDown: find, onPointerMove: find, onPointerLeave: () => onHover(null) };
}

const positionOf = (step, steps) => `${((step + 0.5) / steps) * 100}%`;

// The hours of the day above the strips, or the time under the pointer.
export function StripAxis({ activity: { start, stepSeconds }, steps, hover }) {
  const from = new Date(start).getTime();
  const timeAt = (step) => from + step * stepSeconds * 1000;
  return (
    <div className="relative h-5 text-sm text-muted" aria-hidden="true">
      {hover === null ? (
        <TimeAxis marks={findTimeMarks(from, timeAt(steps), '24h')} />
      ) : (
        <span className={`absolute font-semibold whitespace-nowrap text-ink ${hover > steps / 2 ? '-translate-x-full pr-1' : 'pl-1'}`} style={{ left: positionOf(hover, steps) }}>
          {formatTime(timeAt(hover))}
        </span>
      )}
    </div>
  );
}

// The CPU use of one server over the last 24 hours. Times with a problem are coloured,
// whatever caused it, and times without readings stay empty.
export default function Strip({ activity, serverId, hover, onHover, className = 'h-10' }) {
  const { cpu, level } = activity.servers[serverId] ?? { cpu: [], level: [] };
  const steps = cpu.length;
  const shapes = useMemo(
    () => COLORS.map((_, wanted) => ({
      bars: drawBars(cpu.map((value, step) => (level[step] === wanted ? value : null))),
      background: wanted ? drawBars(level.map((value) => (value === wanted ? 100 : null))) : ''
    })),
    [cpu, level]
  );
  if (!steps) return null;

  return (
    <div
      role="img"
      aria-label={describeStrip({ cpu, level }, activity.start, activity.stepSeconds)}
      className={`relative touch-pan-y ${className}`}
      {...followPointer(steps, onHover)}
    >
      <svg viewBox={`0 0 ${steps} 100`} preserveAspectRatio="none" className="size-full">
        {shapes.map(({ bars, background }, index) => (
          <g key={COLORS[index]} className={COLORS[index]}>
            <path d={background} opacity="0.25" />
            <path d={bars} />
          </g>
        ))}
      </svg>
      {hover === null ? null : (
        <div className="absolute inset-y-0 border-l border-ink" style={{ left: positionOf(hover, steps) }}>
          <span className={`absolute top-0 rounded bg-page px-1 text-sm font-semibold ${hover > steps / 2 ? 'right-1' : 'left-1'}`}>
            {cpu[hover] === null ? 'Off' : `${cpu[hover]}%`}
          </span>
        </div>
      )}
    </div>
  );
}
