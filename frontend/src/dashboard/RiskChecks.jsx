import Explain from '../components/Explain.jsx';
import Panel, { rowsClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { decide } from '../lib/decide.js';
import { formatClock, formatRecent, formatValue } from '../lib/format.js';
import { CRITICAL_SCORE, RULES, WARNING_SCORE } from '../lib/score.js';
import { useNow } from '../lib/useNow.js';
import useUsual from '../lib/useUsual.js';

// What the score comes from, one reading after the other.
function Why({ server }) {
  const now = useNow();
  return (
    <Panel kind="Risk checks" title={server.risk === null ? `Why ${server.name} has no score` : `Why ${server.name} scored ${server.risk}`}>
      <div className={rowsClass}>
        <p className="flex justify-between gap-4 py-2.5"><span>Last reading received</span><strong>{formatRecent(server.lastSeen, now, formatClock)}</strong></p>
        <ul className="py-2">
          {server.factors.map(({ key, label, reading, warning, critical, score }) => {
            const { unit } = RULES[key];
            return (
              <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem]">
                <span>
                  <span className="font-medium">{label}</span> <span className="text-muted">{formatValue(reading, unit)}</span>
                  <span className="block text-[0.9375rem] text-muted">Warning from {formatValue(warning, unit)}, critical from {formatValue(critical, unit)}</span>
                </span>
                <span className="relative border-l border-edge max-sm:order-last max-sm:col-span-2" aria-hidden="true">
                  <span className="block h-4 rounded-r bg-heat" style={{ width: `${Math.max(1, score)}%` }} />
                  <span className="absolute -inset-y-1 border-l border-warn" style={{ left: `${WARNING_SCORE}%` }} />
                  <span className="absolute -inset-y-1 border-l border-bad" style={{ left: `${CRITICAL_SCORE}%` }} />
                </span>
                <span className="text-right text-muted">{score} points</span>
              </li>
            );
          })}
        </ul>
        <p className="flex justify-between gap-4 py-2.5"><span>Result: the highest of them</span><span className="flex gap-3"><Pill state={server.status} /><strong>{server.risk ?? '–'}</strong></span></p>
      </div>
      <Explain title="How is this worked out?">
        <p>A reading gets {WARNING_SCORE} points at its warning limit and {CRITICAL_SCORE} at its critical one. The server gets the points of the reading that is closest to trouble. CPU counts with its average of the last minute.</p>
        <p>These are fixed rules, not a trained model. So the same readings always give the same score.</p>
      </Explain>
    </Panel>
  );
}

// What each fix is assumed to change, and the score that would follow.
function Fixes({ server }) {
  const { options } = decide(server, useUsual(server).usual);
  if (!options.length) return null;
  return (
    <Panel title="What each fix assumes">
      <ul className={rowsClass}>
        {options.map(({ key, title, from, target, riskAfter }) => (
          <li key={key} className="py-3">
            <p className="flex items-start justify-between gap-4">
              <span><strong className="font-semibold">{title}</strong><span className="block text-[0.9375rem] text-muted">{from > target ? `Assumes: ${RULES[key].label} falls from ${formatValue(from, RULES[key].unit)} to ${formatValue(target, RULES[key].unit)}.` : `${RULES[key].label} is already low, so this changes nothing.`}</span></span>
              <span className="whitespace-nowrap text-muted">{server.risk} to <strong className="text-lg text-ink">{riskAfter}</strong></span>
            </p>
            <span className="relative mt-3 mb-1 block h-3.5" aria-hidden="true">
              <span className="absolute inset-x-0 top-1/2 border-t border-edge" />
              <span className="absolute inset-y-0 border-l border-warn" style={{ left: `${WARNING_SCORE}%` }} />
              <span className="absolute top-1/2 h-1 -translate-y-1/2 bg-muted" style={{ left: `${riskAfter}%`, width: `${server.risk - riskAfter}%` }} />
              <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-ink bg-page" style={{ left: `${server.risk}%` }} />
              <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-page bg-good" style={{ left: `${riskAfter}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <Explain title="How is this worked out?">
        <p>The line goes from 0 to 100. The ring is the score now, the blue dot is the score after the fix, and the amber mark is where a warning begins.</p>
        <p>A fix is assumed to bring its reading back to the usual level of the last week, and at least 10 points below the warning limit. Then the same rules are used again. Sentinel does not change anything on your server.</p>
      </Explain>
    </Panel>
  );
}

export default function RiskChecks({ server }) {
  return (
    <div className="grid items-start gap-16 lg:grid-cols-2">
      <Why server={server} />
      <Fixes server={server} />
    </div>
  );
}
