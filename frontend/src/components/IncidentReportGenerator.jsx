import { useEffect, useMemo, useState } from 'react';
import { formatMetric, formatTime } from '../utils/format.js';

export default function IncidentReportGenerator({ activeServer, summary, alerts = [], operator }) {
  const [typing, setTyping] = useState(false);
  const [lines, setLines] = useState([]);

  const reportLines = useMemo(() => {
    if (!activeServer) return [];
    const server = activeServer;
    return [
      `INCIDENT REPORT: ${server.name}`,
      `Status: ${server.status} with a risk score of ${formatMetric(server.risk)} out of 100.`,
      `Cause: ${server.cause}.`,
      `Latest reading: CPU ${formatMetric(server.cpu, '%')}, RAM ${formatMetric(server.ram, '%')}, disk ${formatMetric(server.disk, '%')}, temperature ${formatMetric(server.temperature, ' C')}.`,
      `Last seen: ${formatTime(server.lastSeen)}.`,
      `All servers: ${summary?.healthy ?? 0} healthy, ${summary?.warning ?? 0} warning, ${summary?.critical ?? 0} critical, ${summary?.offline ?? 0} offline.`,
      `Active alerts: ${alerts.length}.`,
      `Recommendation: ${server.recommendation}`,
      `Prepared for ${operator || 'operator'}.`
    ];
  }, [activeServer, alerts.length, operator, summary]);

  // The report is a snapshot: live updates while it is being written must not restart it.
  const [snapshot, setSnapshot] = useState([]);

  const generate = () => {
    setSnapshot(reportLines);
    setLines([]);
    setTyping(true);
  };

  useEffect(() => {
    if (!typing) return undefined;

    let count = 0;
    const interval = window.setInterval(() => {
      count += 1;
      setLines(snapshot.slice(0, count));
      if (count >= snapshot.length) {
        window.clearInterval(interval);
        setTyping(false);
      }
    }, 420);

    return () => window.clearInterval(interval);
  }, [snapshot, typing]);

  return (
    <article className="surface incident-report-generator">
      <div className="section-title compact">
        <div>
          <p className="eyebrow">Report generator</p>
          <h3>Incident report</h3>
        </div>
        <button type="button" onClick={generate} disabled={typing || !activeServer}>
          {typing ? 'Generating...' : 'Generate Incident Report'}
        </button>
      </div>
      <div className="incident-terminal">
        {(lines.length ? lines : ['Awaiting report generation command.']).map((line, index) => (
          <p key={`${line}-${index}`}><span>&gt;</span>{line}</p>
        ))}
        {typing ? <p className="terminal-cursor"><span>&gt;</span>writing report</p> : null}
      </div>
    </article>
  );
}
