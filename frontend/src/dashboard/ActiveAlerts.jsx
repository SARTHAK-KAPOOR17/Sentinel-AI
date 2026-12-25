import { Link } from 'react-router';
import { linkClass } from '../components/Button.jsx';
import Panel, { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { formatDuration } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';

export default function ActiveAlerts({ servers }) {
  const now = useNow();
  const alerts = servers.flatMap((server) => server.alerts.map((alert) => ({ ...alert, server })));
  return (
    <Panel title="Active alerts" aside={<strong className="text-teal-300">{alerts.length}</strong>}>
      {alerts.length ? (
        <ul className="grid gap-3">
          {alerts.map(({ id, severity, message, advice, openedAt, server }) => (
            <li key={id} className={`flex items-center justify-between gap-4 px-4.5 py-4 ${boxClass}`}>
              <div className="min-w-0">
                <Link to={`/servers/${server.id}`} className="font-bold hover:underline">{server.name}</Link>
                <p className="text-muted">{message}</p>
                <p>{advice}</p>
                <p className="mt-1 text-sm text-muted">For {formatDuration(now - new Date(openedAt))}</p>
              </div>
              <Pill state={severity} />
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">No active alerts. One opens when a server stays above a limit for a minute, or stops reporting.</p>}
      <p className="mt-4"><Link to="/alerts" className={linkClass}>All alerts of the last year</Link></p>
    </Panel>
  );
}
