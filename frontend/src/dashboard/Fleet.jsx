import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import Pill from '../components/Pill.jsx';
import { PRACTICE } from '../lib/practice.js';
import { byUrgency } from '../lib/words.js';

const FOUND_IN = ['name', 'role', 'environment', 'status', 'hostname', 'os'];
// A few servers are found faster by looking.
const MANY = 6;
const byName = (a, b) => a.name.localeCompare(b.name);

// All servers, the most urgent first. A click chooses the one that the page shows. In a
// replay ("linkTo") they keep their order, because their state changes all the time.
export default function Fleet({ servers, selected, fault, linkTo }) {
  const [text, setText] = useState('');
  const { search } = useLocation();
  const wanted = text.trim().toLowerCase();
  const found = servers.filter((server) => FOUND_IN.some((key) => server[key]?.toLowerCase().includes(wanted))).toSorted(linkTo ? byName : byUrgency);
  return (
    <section aria-label="Server fleet" className="overflow-hidden rounded-[10px] bg-glass">
      {servers.length > MANY ? (
        <input
          type="search"
          aria-label="Search servers"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Name, role or status"
          className="m-3 block min-h-10 w-[calc(100%-1.5rem)] rounded-md border border-edge bg-inset px-3 text-ink placeholder:text-muted"
        />
      ) : null}
      {found.length ? (
        <ul className="max-h-[22rem] overflow-y-auto sm:max-xl:grid sm:max-xl:grid-cols-2">
          {found.map((server) => {
            const isSelected = server.id === selected.id;
            return (
              <li key={server.id} className="min-w-0">
                <Link
                  to={linkTo?.(server) ?? { pathname: `/servers/${server.id}`, search }}
                  replace={Boolean(linkTo)}
                  aria-current={isSelected ? 'true' : undefined}
                  className="flex items-center justify-between gap-3 border-l-4 border-transparent px-3.5 py-2 leading-snug -outline-offset-3 hover:bg-wash aria-[current=true]:border-accent aria-[current=true]:bg-wash"
                >
                  <span className="min-w-0">
                    <strong className="block truncate font-semibold">{server.name}</strong>
                    <span className="block truncate text-[0.875rem] text-muted">{isSelected && fault ? `Simulation: ${fault.key ? PRACTICE[fault.key].title.toLowerCase() : 'a fix'}` : server.role}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-lg"><Pill state={server.status} isShort /><strong>{server.risk ?? '–'}</strong></span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="p-4 text-muted">No server matches your search.</p>}
    </section>
  );
}
