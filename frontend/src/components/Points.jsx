import { CRITICAL_SCORE, WARNING_SCORE } from '../lib/score.js';

// Points from 0 to 100, with a mark where a warning and where a critical state begins.
export default function Points({ score, height = 'h-3' }) {
  return (
    <span className={`relative block bg-surface ${height}`} aria-hidden="true">
      <span className={`absolute inset-0 origin-left rounded-r-[3px] transition-transform duration-700 ease-out ${score >= WARNING_SCORE ? 'bg-heat' : 'bg-series'}`} style={{ transform: `scaleX(${Math.min(100, score) / 100})` }} />
      <span className="absolute -inset-y-0.5 border-l border-warn" style={{ left: `${WARNING_SCORE}%` }} />
      <span className="absolute -inset-y-0.5 border-l border-bad" style={{ left: `${CRITICAL_SCORE}%` }} />
    </span>
  );
}
