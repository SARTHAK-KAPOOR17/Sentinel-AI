import { useId } from 'react';
import { CRITICAL_SCORE, WARNING_SCORE } from '../lib/score.js';

const LEVELS = [
  ['text-good', 0, WARNING_SCORE],
  ['text-warn', WARNING_SCORE, CRITICAL_SCORE],
  ['text-bad', CRITICAL_SCORE, 101]
];

// Each stretch without a gap is a line of its own.
function findStretches(risks) {
  const stretches = [];
  risks.forEach((risk, at) => {
    if (!Number.isFinite(risk)) return;
    if (at && Number.isFinite(risks[at - 1])) stretches.at(-1).push([at, risk]);
    else stretches.push([[at, risk]]);
  });
  return stretches;
}

// Risk over time, from 0 to 100. The part above a limit has the colour of that state.
export default function Ridge({ risks, length = risks.length - 1, hasLimit = true, className = 'size-full' }) {
  const id = useId().replace(/\W/g, '');
  const lines = findStretches(risks).map((points) => ({
    line: points.map(([at, risk], i) => `${i ? 'L' : 'M'}${at} ${100 - risk}`).join(''),
    end: `L${points.at(-1)[0]} 100L${points[0][0]} 100Z`
  }));
  return (
    <svg viewBox={`0 0 ${Math.max(1, length)} 100`} preserveAspectRatio="none" className={`block overflow-visible ${className}`} aria-hidden="true">
      {LEVELS.map(([color, low, high]) => (
        <g key={color} className={color} clipPath={`url(#${id}${low})`}>
          <clipPath id={`${id}${low}`}><rect x="-1" width={length + 2} y={100 - high} height={high - low + (low ? 0 : 1)} /></clipPath>
          <path d={lines.map(({ line, end }) => line + end).join('')} fill="currentColor" opacity="0.24" />
          <path d={lines.map(({ line }) => line).join('')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {hasLimit ? <path d={`M0 ${100 - WARNING_SCORE}H${length}`} className="stroke-muted" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}
