import { useState } from 'react';
import { useSearchParams } from 'react-router';
import Chart from '../components/Chart.jsx';
import Segments from '../components/Segments.jsx';
import { formatClock, formatMoment, formatTime, formatValue } from '../lib/format.js';
import { CHARTS } from '../lib/measures.js';
import { useHistory } from '../queries.js';

const RANGES = { live: 'Live', '1h': '1 hour', '24h': '24 hours', '7d': '7 days', '30d': '30 days' };
const VIEWS = { charts: 'Charts', table: 'Table' };
const COLUMNS = CHARTS.flatMap(({ unit, series }) => series.map((one) => ({ ...one, unit })));
const TIMES = { live: formatClock, '1h': formatTime };

function describeAvailability(availability) {
  if (availability === undefined) return 'Each new reading appears here as it arrives.';
  const percent = availability * 100;
  if (percent >= 99.95) return 'It reported all the time.';
  return `It reported ${percent < 1 ? 'less than 1' : percent.toFixed(percent > 99 ? 1 : 0)}% of the time.`;
}

function Table({ history, columns }) {
  const timeOf = TIMES[history.range] ?? formatMoment;
  return (
    <div className="max-h-120 overflow-auto rounded-lg border border-slate-400/15" role="region" aria-label="Readings as a table" tabIndex={0}>
      <table className="w-full text-right whitespace-nowrap tabular-nums">
        <thead className="sticky top-0 bg-inset">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-semibold">Time</th>
            {columns.map(({ name, label }) => <th key={name} scope="col" className="px-4 py-2.5 font-semibold">{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {history.points.toReversed().map((point) => (
            <tr key={point.time} className="border-t border-slate-400/15">
              <th scope="row" className="px-4 py-1.5 text-left font-normal">{timeOf(point.time)}</th>
              {columns.map(({ name, unit }) => <td key={name} className="px-4 py-1.5">{formatValue(point[name], unit)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// What a server has reported, over the time that the reader chooses. The choice is
// part of the address, so that a link shows the same.
export default function History({ server }) {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState('charts');
  const [hover, setHover] = useState(null);
  const usual = server.status === 'Offline' ? '24h' : 'live';
  const range = RANGES[params.get('range')] ? params.get('range') : usual;
  const { data: history, error, isPlaceholderData } = useHistory(server.id, range);

  // While another range loads, the charts still show the last one, whose steps are
  // other moments.
  const point = (step) => setHover(isPlaceholderData ? null : step);
  const chooseRange = (next) => {
    setHover(null);
    setParams({ range: next }, { replace: true });
  };
  const isMeasured = ({ name }) => history.points.some((point) => Number.isFinite(point[name]));
  const charts = history ? CHARTS.filter(({ series }) => series.some(isMeasured)) : [];

  return (
    <section aria-label="History" className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-slate-300">
          {history ? (charts.length ? describeAvailability(history.availability) : 'It did not report in this time.') : null}
        </p>
        <div className="flex flex-wrap gap-3">
          <Segments label="Time" options={RANGES} value={range} onChange={chooseRange} />
          <Segments label="Show as" options={VIEWS} value={view} onChange={setView} />
        </div>
      </div>
      {error && !history ? <p role="alert" className="mt-4 text-bad">{error.message}</p> : null}
      {/* As high as the charts, so that nothing below them jumps when they arrive. */}
      {!history && !error ? <div className="mt-4 h-192 lg:h-96" /> : null}
      <div className={`mt-4 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={isPlaceholderData}>
        {charts.length && view === 'charts' ? (
          <div className="grid gap-4 lg:grid-cols-2 lg:[&>:last-child:nth-child(odd)]:col-span-2">
            {charts.map((chart) => (
              <section key={chart.title} aria-label={chart.title} className="min-w-0 rounded-[22px] border border-line bg-surface p-4 sm:p-6">
                <h3 className="mb-5 text-xl">{chart.title}</h3>
                <Chart {...chart} history={history} hover={hover} onHover={point} />
              </section>
            ))}
          </div>
        ) : null}
        {charts.length && view === 'table' ? <Table history={history} columns={COLUMNS.filter(isMeasured)} /> : null}
      </div>
    </section>
  );
}
