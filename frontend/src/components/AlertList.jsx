import { Link } from 'react-router';
import { formatDuration, formatRecent } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { boxClass } from './Panel.jsx';
import Pill from './Pill.jsx';

function describeTime({ openedAt, closedAt }, now) {
  const length = formatDuration(new Date(closedAt ?? now) - new Date(openedAt));
  return closedAt ? `${formatRecent(openedAt, now)}, for ${length}` : `Since ${formatRecent(openedAt, now)}, ${length} so far`;
}

export default function AlertList({ alerts, names }) {
  const now = useNow();
  return (
    <ul className="grid gap-2.5">
      {alerts.map((alert) => (
        <li key={alert.id} className={`flex flex-wrap items-center gap-x-5 gap-y-1 px-4.5 py-3 ${boxClass}`}>
          <p className="flex-1 basis-60">
            <Link to={`/servers/${alert.serverId}`} className="font-bold hover:underline">{names.get(alert.serverId) ?? 'A server'}</Link>
            <span className="block text-slate-300">{alert.message}</span>
          </p>
          <p className="text-muted max-sm:order-last max-sm:w-full">{describeTime(alert, now)}</p>
          {alert.closedAt ? <Pill state="healthy">resolved</Pill> : <Pill state={alert.severity} />}
        </li>
      ))}
    </ul>
  );
}
