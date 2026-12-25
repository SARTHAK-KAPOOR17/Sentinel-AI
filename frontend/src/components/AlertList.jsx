import { CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { formatDuration, formatRecent } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';

const LOOKS = {
  warning: [TriangleAlert, 'text-warn-text', 'Warning'],
  critical: [OctagonAlert, 'text-bad-text', 'Critical'],
  closed: [CircleCheck, 'text-muted', 'Resolved']
};

function describeTime({ openedAt, closedAt }, now) {
  const length = formatDuration(new Date(closedAt ?? now) - new Date(openedAt));
  return closedAt ? `${formatRecent(openedAt, now)}, for ${length}` : `Since ${formatRecent(openedAt, now)}, ${length} so far`;
}

// Without names, the server is not mentioned. That is for the page of one server.
export default function AlertList({ alerts, names }) {
  const now = useNow();
  return (
    <ul className="border-b border-line">
      {alerts.map((alert) => {
        const [Icon, color, state] = LOOKS[alert.closedAt ? 'closed' : alert.severity];
        return (
          <li key={alert.id} className="grid grid-cols-[auto_1fr] gap-x-3 border-t border-line py-3 sm:grid-cols-[auto_1fr_auto]">
            <Icon className={`mt-1 size-4 ${color}`} aria-hidden="true" />
            <p>
              <span className="sr-only">{state}: </span>
              {names ? <><Link to={`/servers/${alert.serverId}`} className="font-semibold hover:underline">{names.get(alert.serverId) ?? 'A server'}</Link>{': '}</> : null}
              {alert.message}
            </p>
            <p className="text-muted max-sm:col-start-2">{describeTime(alert, now)}</p>
          </li>
        );
      })}
    </ul>
  );
}
