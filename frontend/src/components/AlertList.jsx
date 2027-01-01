import { Link } from 'react-router';
import { formatDuration, formatRecent } from '../lib/format.js';
import { canReplay, replayPath } from '../lib/replay.js';
import { useNow } from '../lib/useNow.js';
import { linkClass } from './Button.jsx';
import { rowsClass } from './Panel.jsx';
import Pill from './Pill.jsx';

function describeTime({ openedAt, closedAt }, now) {
  const length = formatDuration(new Date(closedAt ?? now) - new Date(openedAt));
  return closedAt ? `${formatRecent(openedAt, now)}, for ${length}` : `Since ${formatRecent(openedAt, now)}, ${length} so far`;
}

export default function AlertList({ alerts, names }) {
  const now = useNow();
  return (
    <ul className={rowsClass}>
      {alerts.map((alert) => (
        <li key={alert.id} className="flex flex-wrap items-center gap-x-8 gap-y-1 py-3.5">
          <p className="flex-1 basis-60">
            <Link to={`/servers/${alert.serverId}`} className="font-semibold hover:underline">{names.get(alert.serverId) ?? 'A server'}</Link>
            <span className="block text-muted">{alert.message}</span>
          </p>
          {canReplay(alert, now) ? <Link to={replayPath(alert)} state={{ play: true }} className={linkClass}>Replay<span className="sr-only"> {names.get(alert.serverId)}, {alert.message}</span></Link> : null}
          <p className="text-muted max-sm:order-last max-sm:w-full">{describeTime(alert, now)}</p>
          {alert.closedAt ? <Pill state="healthy">Resolved</Pill> : <Pill state={alert.severity} />}
        </li>
      ))}
    </ul>
  );
}
