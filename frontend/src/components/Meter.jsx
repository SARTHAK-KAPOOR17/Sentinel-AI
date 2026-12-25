import { formatValue } from '../lib/format.js';
import { toneOfReading } from '../lib/words.js';

const COLORS = { quiet: 'bg-strip', warn: 'bg-warn', bad: 'bg-bad' };
const position = (value) => `${Math.min(100, Math.max(0, value))}%`;

// A present value, and how far it is from its limits. The short lines mark them.
export default function Meter({ label, value, unit, factor }) {
  if (!Number.isFinite(value)) return null;
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd>
        <span className="text-2xl font-semibold tabular-nums">{formatValue(value, unit)}</span>
        {factor ? (
          <>
            <span className="relative mt-2 mb-2.5 block h-2 bg-wash" aria-hidden="true">
              <span className={`block h-full ${COLORS[toneOfReading(factor)]}`} style={{ width: position(value) }} />
              {[factor.warning, factor.critical].map((limit) => <span key={limit} className="absolute -inset-y-1 border-l-2 border-ink" style={{ left: position(limit) }} />)}
            </span>
            <span className="text-sm text-muted">Warning from {formatValue(factor.warning, unit)}, critical from {formatValue(factor.critical, unit)}</span>
          </>
        ) : null}
      </dd>
    </div>
  );
}
