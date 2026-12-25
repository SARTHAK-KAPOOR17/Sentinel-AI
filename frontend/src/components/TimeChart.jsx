import { useMemo } from 'react';
import { formatMoment, formatTime, formatValue } from '../lib/format.js';
import { drawBand, drawLine, findTimeMarks, roundUp } from '../lib/plot.js';
import { followPointer } from './Strip.jsx';
import TimeAxis from './TimeAxis.jsx';

const KEYS = { ArrowLeft: -1, ArrowRight: 1 };
// Percentages and temperatures always use the same scale, so that charts can be compared.
const FIXED_SCALE = { percent: 100, degrees: 100 };

// The numbers beside the chart: what they are divided by, and how they are written.
function describeAxis(unit, max) {
  if (unit === 'percent') return { divisor: 1, sign: '%' };
  if (unit === 'degrees') return { divisor: 1, sign: '', name: '°C' };
  if (unit === 'milliseconds') return { divisor: 1, sign: '', name: 'ms' };
  return max < 1000 ? { divisor: 1, sign: '', name: 'KB/s' } : { divisor: 1000, sign: '', name: 'MB/s' };
}

// Above this share of the height, there is no room for the name of the limit over its line.
const HIGH_LIMIT = 0.85;

function summarize(averages, peaks) {
  const measured = averages.filter(Number.isFinite);
  if (!measured.length) return null;
  return { average: measured.reduce((sum, value) => sum + value, 0) / measured.length, peak: Math.max(...peaks.filter(Number.isFinite)) };
}

// One measured value over time: a line for the average of each step, and a lighter
// band up to its highest value. All charts of a page share the step under the
// pointer, so they can be compared at one moment.
export default function TimeChart({ title, name, unit, history, limit, hover, onHover }) {
  const { points, range } = history;
  const { averages, peaks, summary, max } = useMemo(() => {
    const averages = points.map((point) => point[name]);
    const peaks = points.map((point) => point[`${name}Peak`]);
    const summary = summarize(averages, peaks);
    return { averages, peaks, summary, max: FIXED_SCALE[unit] ?? roundUp(summary?.peak) };
  }, [points, name, unit]);
  const shape = useMemo(() => ({ line: drawLine(averages, max), band: drawBand(averages, peaks, max) }), [averages, peaks, max]);
  if (!summary) return null;

  const axis = describeAxis(unit, max);
  const start = new Date(points[0].time).getTime();
  const end = start + points.length * history.stepSeconds * 1000;
  const timeOf = range === '1h' || range === '24h' ? formatTime : formatMoment;
  const shown = hover === null ? summary : { average: averages[hover], peak: peaks[hover] };
  const reading = Number.isFinite(shown.average)
    ? `average ${formatValue(shown.average, unit)}, highest ${formatValue(shown.peak, unit)}`
    : 'no readings';

  const move = (event) => {
    if (event.key === 'Escape') return onHover(null);
    if (!KEYS[event.key]) return undefined;
    event.preventDefault();
    const next = (hover ?? points.length) + KEYS[event.key];
    return onHover(Math.min(points.length - 1, Math.max(0, next)));
  };

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg">{title}{axis.name ? <span className="font-normal text-muted"> in {axis.name}</span> : null}</h3>
        <span className="text-muted tabular-nums">
          {hover === null ? null : <strong className="text-ink">{timeOf(points[hover].time)}: </strong>}
          {reading}
        </span>
      </figcaption>
      <div className="mt-2 grid grid-cols-[2.75rem_1fr]">
        <div className="relative h-36 text-right text-sm text-muted" aria-hidden="true">
          {[1, 0.5, 0].map((share) => (
            <span key={share} className="absolute right-2 -translate-y-1/2 tabular-nums" style={{ top: `${(1 - share) * 100}%` }}>
              {(share * max) / axis.divisor}{axis.sign}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${title} over time`}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={hover ?? points.length - 1}
          aria-valuetext={hover === null ? reading : `${timeOf(points[hover].time)}: ${reading}`}
          className="relative h-36 touch-pan-y"
          onKeyDown={move}
          onBlur={() => onHover(null)}
          {...followPointer(points.length, onHover)}
        >
          {[0, 50, 100].map((top) => <div key={top} className="absolute inset-x-0 border-t border-line" style={{ top: `${top}%` }} />)}
          <svg viewBox={`0 0 ${points.length} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <path d={shape.band} className="fill-accent" opacity="0.2" />
            <path d={shape.line} className="fill-none stroke-accent" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {limit ? (
            <div className="absolute inset-x-0 border-t-[1.5px] border-dashed border-muted" style={{ top: `${(1 - limit / max) * 100}%` }}>
              <span className={`absolute left-0 text-sm leading-5 text-muted ${limit / max > HIGH_LIMIT ? 'top-0' : 'bottom-0'}`}>Warning from {formatValue(limit, unit)}</span>
            </div>
          ) : null}
          {hover === null ? null : <div className="absolute inset-y-0 border-l border-ink" style={{ left: `${((hover + 0.5) / points.length) * 100}%` }} />}
        </div>
        <div className="relative col-start-2 mt-1.5 h-5 text-sm text-muted" aria-hidden="true">
          <TimeAxis marks={findTimeMarks(start, end, range)} />
        </div>
      </div>
    </figure>
  );
}
