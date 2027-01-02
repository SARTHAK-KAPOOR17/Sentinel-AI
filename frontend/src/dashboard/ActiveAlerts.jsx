import { Link } from 'react-router';
import { linkClass } from '../components/Button.jsx';
import Panel, { rowsClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import { formatDuration, formatRecent } from '../lib/format.js';
import { canReplay, replayPath } from '../lib/replay.js';
import { useNow } from '../lib/useNow.js';

export default function ActiveAlerts({ servers, aside }) {
  const now = useNow();
  const alerts = servers.flatMap((server) => server.alerts.map((alert) => ({ ...alert, server })));
  return (
    <Panel title="Active alerts" aside={aside}>
      {alerts.length ? (
        <ul className={rowsClass}>
          {alerts.map(({ id, severity, message, advice, openedAt, server }) => (
            <li key={id} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[1fr_auto]">
              <p className="flex flex-wrap items-center gap-x-4"><Link to={`/servers/${server.id}`} className="font-semibold hover:underline">{server.name}</Link><Pill state={severity} /></p>
              <p className="text-muted">Since {formatRecent(openedAt, now)}, for {formatDuration(now - new Date(openedAt))}</p>
              <p className="sm:col-span-2">{message} <span className="text-muted">{advice}</span>{canReplay({ openedAt }, now) ? <> <Link to={replayPath({ serverId: server.id, openedAt })} state={{ play: true }} className={`whitespace-nowrap ${linkClass}`}>Watch how it began<span className="sr-only"> {server.name}, {message}</span></Link></> : null}</p>
            </li>
          ))}
        </ul>
      ) : <p className="border-y border-line py-4 text-muted">No active alerts. One opens when a server stays above a limit for a minute, or stops reporting.</p>}
      <p className="mt-4"><Link to="/alerts" className={linkClass}>All alerts of the last year</Link></p>
    </Panel>
  );
}
