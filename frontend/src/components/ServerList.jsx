import { useState } from 'react';
import { Link } from 'react-router';
import { formatRecent, formatValue } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { byUrgency, toneOfReading } from '../lib/words.js';
import Status from './Status.jsx';
import Strip, { StripAxis } from './Strip.jsx';

const RESOURCES = [['cpu', 'CPU'], ['ram', 'Memory'], ['disk', 'Disk']];
const COLORS = { quiet: '', warn: 'font-bold text-warn-text', bad: 'font-bold text-bad-text' };
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_repeat(3,auto)] items-center gap-x-5 lg:grid-cols-[minmax(0,1fr)_repeat(3,3.75rem)_minmax(0,2fr)] lg:gap-x-6';

function describeState(server, now) {
  if (server.status === 'Offline') return `Offline since ${formatRecent(server.lastSeen, now)}`;
  if (server.status === 'Pending') return 'Waiting for the first reading';
  return server.status === 'Healthy' ? 'Healthy' : server.cause;
}

function Reading({ server, name, label }) {
  // Old values would look like the present ones.
  const isCurrent = !['Offline', 'Pending'].includes(server.status);
  const factor = server.factors.find(({ key }) => key === name) ?? {};
  return (
    <div className="text-right">
      <dt className="text-sm text-muted lg:sr-only">{label}</dt>
      <dd className={`text-lg tabular-nums ${COLORS[toneOfReading(factor)]}`}>{formatValue(isCurrent ? server[name] : null, 'percent')}</dd>
    </div>
  );
}

function ServerRow({ server, activity, hover, onHover, isLink }) {
  const now = useNow();
  return (
    <li className={`relative border-t border-line py-3.5 ${COLUMNS} ${isLink ? 'hover:bg-wash' : ''}`}>
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold">
          {isLink ? <Link to={`/servers/${server.id}`} className="after:absolute after:inset-0">{server.name}</Link> : server.name}
        </p>
        <Status server={server}>{describeState(server, now)}</Status>
      </div>
      <dl className="contents">
        {RESOURCES.map(([name, label]) => <Reading key={name} server={server} name={name} label={label} />)}
      </dl>
      <div className="relative col-span-full mt-2.5 min-h-10 lg:col-span-1 lg:mt-0">
        {activity ? <Strip activity={activity} serverId={server.id} hover={hover} onHover={onHover} /> : null}
      </div>
    </li>
  );
}

// All servers below each other, the most urgent first. The strips share one time
// axis, so a problem that hit several servers at once lines up.
export default function ServerList({ servers, activity, isLink = true }) {
  const [hover, setHover] = useState(null);
  const steps = activity ? 86_400 / activity.stepSeconds : 0;
  return (
    <div>
      <div className={`pb-1.5 text-sm text-muted ${COLUMNS}`} aria-hidden="true">
        <span className="max-lg:hidden">Server</span>
        {RESOURCES.map(([name, label]) => <span key={name} className="text-right max-lg:hidden">{label}</span>)}
        <div className="col-span-full min-h-5 lg:col-span-1">{activity ? <StripAxis activity={activity} steps={steps} hover={hover} /> : null}</div>
      </div>
      <ul className="border-b border-line">
        {servers.toSorted(byUrgency).map((server) => (
          <ServerRow key={server.id} server={server} activity={activity} hover={hover} onHover={setHover} isLink={isLink} />
        ))}
      </ul>
      <p className="mt-2.5 max-w-3xl text-sm text-muted">
        The bars show the highest CPU use over the last 24 hours. Yellow and red mark times when a limit was crossed, and breaks are times without readings.
      </p>
    </div>
  );
}
