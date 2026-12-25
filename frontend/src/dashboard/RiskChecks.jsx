import Panel from '../components/Panel.jsx';
import { formatClock, formatRecent, formatValue } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { toneOf, toneOfReading } from '../lib/words.js';

const SIGNS = { quiet: ['ok', 'text-cyan-300'], warn: ['!', 'text-warn'], bad: ['!!', 'text-bad'] };

function describeFactor({ key, label, reading, warning, critical, score }) {
  const unit = key === 'temperature' ? 'degrees' : 'percent';
  const value = `${formatValue(reading, unit)}${key === 'cpu' ? ' in the last minute' : ''}`;
  return {
    title: `Check ${label}`,
    text: `${value} gives ${score} of 100 points.`,
    note: `Warning from ${formatValue(warning, unit)}, critical from ${formatValue(critical, unit)}.`,
    tone: toneOfReading({ reading, warning, critical })
  };
}

// The rules behind the score, one after the other. The light that wanders through them
// is only a picture: all of them are checked with every reading.
export default function RiskChecks({ server }) {
  const now = useNow();
  const isOffline = server.status === 'Offline';
  const rows = [
    { title: 'Check heartbeat', text: `Last reading received at ${formatRecent(server.lastSeen, now, formatClock)}.`, tone: isOffline ? 'bad' : 'quiet' },
    ...server.factors.map(describeFactor),
    { title: `Result: ${server.status}`, text: `${server.cause}. ${server.recommendation}`, tone: isOffline ? 'bad' : toneOf(server) }
  ];
  return (
    <Panel
      look="lit"
      eyebrow="Risk checks"
      title="How the score is worked out"
      className="reveal flex flex-col"
      aside={
        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs tracking-[0.2em] uppercase ${isOffline ? 'border-slate-400/25 text-slate-300' : 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'}`}>
          <span className="size-2 animate-glow rounded-full bg-current" />
          {isOffline ? 'waiting' : 'live'}
        </span>
      }
    >
      <p className="mb-4 text-slate-300">
        A resource gets 60 points at its warning limit and 85 at its critical one. The server gets the score of the resource that is closest to trouble. These are fixed rules, not a trained model.
      </p>
      <div className="flex flex-1 flex-col rounded-[1.4rem] border border-cyan-300/15 bg-slate-950/65 p-3 font-mono sm:p-4">
        <div className="mb-3 flex gap-2" aria-hidden="true">
          {['bg-rose-400', 'bg-amber-400', 'bg-emerald-400'].map((color) => <span key={color} className={`size-2 rounded-full ${color}`} />)}
        </div>
        <ol className="grid flex-1 auto-rows-[minmax(min-content,5.5rem)] content-start gap-2.5" style={{ '--rows': rows.length }}>
          {rows.map(({ title, text, note, tone }, index) => (
            <li key={title} className="checking relative grid grid-cols-[2rem_1fr] items-center gap-x-3 rounded-2xl border border-slate-400/12 bg-slate-900/60 px-3 py-2.5 sm:grid-cols-[2.5rem_1fr_auto]" style={{ '--row': index }}>
              <span className={`text-xs font-black uppercase ${SIGNS[tone][1]}`}>{SIGNS[tone][0]}</span>
              <div>
                <h3 className="text-[0.95rem] font-bold text-sky-100">{title}</h3>
                <p className="text-[0.95rem] text-slate-300">{text}{note ? <span className="text-muted"> {note}</span> : null}</p>
              </div>
              <span className="text-xs text-slate-400 max-sm:hidden" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
