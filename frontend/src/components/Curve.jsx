import { CRITICAL_SCORE, pointsFor, WARNING_SCORE } from '../lib/score.js';

const STEPS = Array.from({ length: 101 }, (_, value) => value);
const GRID = [0, 25, 50, 75, 100];

// How many points each value of a reading gives, with the value of this moment as a dot
// and the usual range as a band.
export default function Curve({ limits, reading, usual, height = 'h-14', hasLabels = false, unit = '%' }) {
  const line = STEPS.map((value) => `${value ? 'L' : 'M'}${value} ${(100 - pointsFor(value, limits)).toFixed(1)}`).join('');
  const now = Math.min(100, Math.max(0, reading));
  const size = hasLabels ? 'size-4' : 'size-3';
  return (
    <span className={`block ${hasLabels ? 'pr-5 pb-7 pl-10' : ''}`} aria-hidden="true">
      <span className={`relative block border-b border-line ${height}`}>
        {usual ? <span className="absolute inset-y-0 bg-series/25" style={{ left: `${usual.low}%`, width: `${Math.max(1.5, usual.high - usual.low)}%` }}>{hasLabels ? <span className="absolute top-1 left-1/2 -translate-x-1/2 text-sm text-muted">usual</span> : null}</span> : null}
        {hasLabels ? GRID.map((value) => (
          <span key={value} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${value}%` }}><span className="absolute -left-10 w-8 -translate-y-1/2 text-right text-sm text-muted">{value}</span></span>
        )) : null}
        <span className="absolute inset-x-0 border-t border-dashed border-muted" style={{ bottom: `${WARNING_SCORE}%` }}>{hasLabels ? <span className="absolute bottom-0.5 left-1 text-sm text-muted">A warning begins at {WARNING_SCORE}</span> : null}</span>
        {hasLabels ? <span className="absolute inset-x-0 border-t border-dashed border-muted" style={{ bottom: `${CRITICAL_SCORE}%` }}><span className="absolute bottom-0.5 left-1 text-sm text-muted">Critical from {CRITICAL_SCORE}</span></span> : null}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={line} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" className="stroke-series" />
        </svg>
        {hasLabels ? GRID.map((value) => <span key={value} className="absolute top-full mt-1 -translate-x-1/2 text-sm text-muted" style={{ left: `${value}%` }}>{value}{unit}</span>) : null}
        <span className={`absolute -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-page bg-heat ${size}`} style={{ left: `${now}%`, bottom: `${pointsFor(reading, limits)}%` }} />
      </span>
    </span>
  );
}
