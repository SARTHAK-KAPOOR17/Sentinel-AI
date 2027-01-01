import { useMemo } from 'react';
import { Link, useLocation } from 'react-router';
import Explain from '../components/Explain.jsx';
import Panel from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import Ridge from '../components/Ridge.jsx';
import { assess, CRITICAL_SCORE, ownLimits, WARNING_SCORE } from '../lib/score.js';
import { byUrgency } from '../lib/words.js';
import { useHistory } from '../queries.js';

const MOST = 6;

function Row({ server, isSelected }) {
  const { search } = useLocation();
  const { data: history } = useHistory(server.id, '1h');
  const risks = useMemo(() => history?.points.map((point) => assess(point, ownLimits(server)).risk) ?? [], [history, server]);
  const hasReadings = risks.some(Number.isFinite);
  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-6 gap-y-2 border-l-4 py-1 pl-3 md:grid-cols-[11rem_minmax(0,1fr)_6.5rem] ${isSelected ? 'border-accent' : 'border-transparent'}`}>
      <p className="min-w-0 leading-snug">
        <Link to={{ pathname: `/servers/${server.id}`, search }} aria-current={isSelected ? 'true' : undefined} className="block truncate font-semibold hover:underline">{server.name}</Link>
        <span className="block truncate text-[0.9375rem] text-muted">{server.role}</span>
      </p>
      <p className="leading-snug md:order-last"><strong className="block text-lg">{server.risk ?? '–'}</strong><span className="text-[0.9375rem]"><Pill state={server.status} /></span></p>
      <div className="h-16 border-b border-line max-md:col-span-2">
        {hasReadings ? <Ridge risks={risks} hasLimit={isSelected} /> : <p className="pt-9 text-[0.9375rem] text-muted">{history ? 'No readings in this hour' : ''}</p>}
      </div>
    </li>
  );
}

// The risk of all servers, minute by minute, on one scale.
export default function LastHour({ servers, selected }) {
  const shown = servers.filter(({ status }) => status !== 'Pending').toSorted(byUrgency).slice(0, MOST);
  if (!shown.length) return null;
  return (
    <Panel data-tour="hour" title="The last hour">
      <ul className="grid gap-4">{shown.map((server) => <Row key={server.id} server={server} isSelected={server.id === selected.id} />)}</ul>
      <Explain>
        <p>Each line is the risk of one server, minute by minute, from 0 at the bottom to 100 at the top. It turns amber at {WARNING_SCORE}, where a warning begins, and red at {CRITICAL_SCORE}, where it gets critical. A gap means that the server did not report.</p>
      </Explain>
    </Panel>
  );
}
