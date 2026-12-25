import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import Panel, { boxClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import Strip from '../components/Strip.jsx';
import { formatValue } from '../lib/format.js';
import { healthOf, isReporting } from '../lib/summary.js';
import { byUrgency } from '../lib/words.js';
import { useActivity } from '../queries.js';

const FOUND_IN = ['name', 'role', 'environment', 'status', 'hostname', 'os'];

function Tile({ server, activity, isSelected }) {
  const { search } = useLocation();
  // Old values would look like the present ones.
  const now = isReporting(server) ? server : {};
  const values = [['CPU', now.cpu], ['Memory', now.ram], ['Health', healthOf(now)]];
  return (
    <li className="min-w-0">
      <Link
        to={{ pathname: `/servers/${server.id}`, search }}
        aria-current={isSelected ? 'true' : undefined}
        className="block h-full rounded-lg border-2 border-transparent bg-[#d9e0e8] px-4.5 py-3.5 text-slate-900 transition duration-200 hover:-translate-y-0.5 hover:border-blue-500 hover:shadow-[0_12px_26px_rgb(37_99_235/0.35)] aria-[current=true]:border-cyan-400"
      >
        <span className="flex items-center justify-between gap-3">
          <strong className="truncate">{server.name}</strong>
          <Pill state={server.status} />
        </span>
        <span className="mt-2 flex flex-wrap justify-between gap-x-2 text-sm font-bold whitespace-nowrap text-slate-600 tabular-nums">
          {values.map(([label, value]) => <span key={label}>{label} <span className="text-slate-800">{formatValue(value, 'percent')}</span></span>)}
        </span>
        <span className="mt-2.5 block h-8">{activity ? <Strip activity={activity} serverId={server.id} className="size-full" /> : null}</span>
      </Link>
    </li>
  );
}

// All servers, the most urgent first. A click shows one of them in the panel above.
export default function Fleet({ servers, selected }) {
  const [search, setSearch] = useState('');
  const activity = useActivity();
  const wanted = search.trim().toLowerCase();
  const found = servers.filter((server) => FOUND_IN.some((key) => server[key]?.toLowerCase().includes(wanted))).toSorted(byUrgency);
  return (
    <Panel id="fleet" eyebrow="Your servers" title="Server fleet" aside={<strong className="text-teal-300">{found.length}/{servers.length}</strong>}>
      <label className="block font-bold text-muted">
        Search
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name, role, environment, status"
          className="mt-1.5 block min-h-12 w-full rounded-lg bg-white px-3.5 text-slate-900 placeholder:text-slate-500"
        />
      </label>
      {found.length ? (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {found.map((server) => <Tile key={server.id} server={server} activity={activity} isSelected={server.id === selected.id} />)}
        </ul>
      ) : <p className={`mt-4 p-4 text-muted ${boxClass}`}>No server matches your search.</p>}
      <p className="mt-4 text-sm text-muted">The bars are the CPU use of the last 24 hours. Yellow and red mark times when a limit was crossed.</p>
    </Panel>
  );
}
