import { useEffect, useState } from 'react';
import Button from '../components/Button.jsx';
import Panel from '../components/Panel.jsx';
import { formatMoment, formatValue } from '../lib/format.js';
import { wantsLessMotion } from '../lib/motion.js';
import { summarize } from '../lib/summary.js';

const PER_LINE = 420;

function write(server, servers, reader) {
  const { healthy, warning, critical, offline } = summarize(servers);
  const value = (name, unit = 'percent') => formatValue(server[name], unit);
  return [
    `INCIDENT REPORT: ${server.name}`,
    `Status: ${server.status}${server.risk === null ? '' : `, with a risk score of ${server.risk} out of 100`}.`,
    `Cause: ${server.cause}.`,
    `Latest reading: CPU ${value('cpu')}, memory ${value('ram')}, disk ${value('disk')}, temperature ${value('temperature', 'degrees')}.`,
    `Last seen: ${formatMoment(server.lastSeen)}.`,
    `All servers: ${healthy} healthy, ${warning} warning, ${critical} critical, ${offline} offline.`,
    `Active alerts: ${servers.flatMap(({ alerts }) => alerts).length}.`,
    `Recommendation: ${server.recommendation}`,
    `Prepared for ${reader}.`
  ];
}

// Writes down the present state, line by line. It is a snapshot: readings that arrive
// meanwhile do not change it.
export default function IncidentReport({ server, servers, reader }) {
  const [lines, setLines] = useState([]);
  const [shown, setShown] = useState(0);
  const isWriting = shown < lines.length;

  useEffect(() => {
    if (!isWriting) return undefined;
    const timer = setTimeout(() => setShown(shown + 1), PER_LINE);
    return () => clearTimeout(timer);
  }, [isWriting, shown]);

  const generate = () => {
    const report = write(server, servers, reader);
    setLines(report);
    setShown(wantsLessMotion() ? report.length : 1);
  };

  return (
    <Panel eyebrow="Report generator" title="Incident report" aside={<Button look="panel" onClick={generate} isBusy={isWriting}>{isWriting ? 'Generating…' : 'Generate incident report'}</Button>}>
      <div role="log" aria-label="Incident report" tabIndex={0} className="min-h-72 space-y-2 rounded-2xl border border-cyan-400/16 bg-slate-950 p-4 font-mono text-[0.95rem] text-slate-300">
        {(shown ? lines.slice(0, shown) : ['Awaiting report generation command.']).map((line) => (
          <p key={line} className="grid animate-rise grid-cols-[1.25rem_1fr]"><span className="text-cyan-300" aria-hidden="true">&gt;</span>{line}</p>
        ))}
        {isWriting ? <p className="grid grid-cols-[1.25rem_1fr]" aria-hidden="true"><span className="text-cyan-300">&gt;</span><span className="h-5 w-2.5 animate-pulse bg-cyan-300" /></p> : null}
      </div>
    </Panel>
  );
}
