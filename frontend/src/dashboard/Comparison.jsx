import { Bar, Grid } from '../components/Bars.jsx';
import Panel from '../components/Panel.jsx';
import Strip from '../components/Strip.jsx';
import { count, formatValue } from '../lib/format.js';
import { RESOURCES } from '../lib/measures.js';
import { isReporting } from '../lib/summary.js';
import { byUrgency } from '../lib/words.js';
import { useActivity } from '../queries.js';

const inWords = (server) => RESOURCES.map(({ name, label }) => `${label} ${formatValue(server[name], 'percent')}`).join(', ');

// The CPU use of each server over the last day. Crossed limits stand out.
export function LastDay({ servers }) {
  const activity = useActivity();
  const shown = servers.filter(({ status }) => status !== 'Pending').toSorted(byUrgency);
  return (
    <Panel title="CPU use, last 24 hours">
      <ul className="grid max-h-96 gap-4 overflow-y-auto" tabIndex={shown.length > 5 ? 0 : undefined}>
        {shown.map((server) => (
          <li key={server.id}>
            <span className="block truncate">{server.name}</span>
            <span className="mt-1 block h-10 border-b border-line">{activity ? <Strip activity={activity} serverId={server.id} className="size-full" /> : null}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[0.9375rem] text-muted">Amber and red mark the times at which a limit was crossed, by any reading.</p>
    </Panel>
  );
}

// The servers beside each other. Those that do not report have nothing to compare.
export default function Comparison({ servers }) {
  const reporting = servers.filter(isReporting);
  return (
    <Panel title="Fleet comparison" aside={<span className="text-muted">{count(reporting.length, 'server')}</span>}>
      {reporting.length ? (
        <div className="pt-2">
          <Grid height="h-56">
            {/* With many servers, the bars keep their width and scroll sideways. */}
            <ul className="flex overflow-x-auto" tabIndex={reporting.length > 3 ? 0 : undefined}>
              {reporting.map((server) => (
                <li key={server.id} className="group relative min-w-20 flex-1 px-2 text-center" aria-label={`${server.name}: ${inWords(server)}`}>
                  <span className="flex h-56 items-end justify-center gap-1" aria-hidden="true">
                    {RESOURCES.map(({ name, color }) => (
                      <span key={name} className="relative h-full w-full max-w-12">
                        <Bar value={server[name]} color={color} />
                        <span className="absolute inset-x-0 text-xs font-bold opacity-0 transition-opacity group-hover:opacity-100" style={{ bottom: `calc(${Math.min(92, server[name])}% + 2px)` }}>{formatValue(Math.round(server[name]), 'percent')}</span>
                      </span>
                    ))}
                  </span>
                  <span className="mt-2 line-clamp-2 wrap-anywhere text-muted" aria-hidden="true">{server.name}</span>
                </li>
              ))}
            </ul>
          </Grid>
          <ul className="mt-3 flex justify-center gap-5 text-muted" aria-hidden="true">
            {RESOURCES.map(({ name, label, color }) => <li key={name} className="flex items-center gap-2"><span className={`size-3 rounded-xs bg-current ${color}`} />{label}</li>)}
          </ul>
        </div>
      ) : <p className="text-muted">No server is reporting at the moment.</p>}
    </Panel>
  );
}
