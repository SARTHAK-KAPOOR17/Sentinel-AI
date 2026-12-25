import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { formatMoment, formatTime, formatValue } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { useHistory } from '../queries.js';
import Loading from './Loading.jsx';
import Segments from './Segments.jsx';
import TimeChart from './TimeChart.jsx';

const RANGES = { '1h': '1 hour', '24h': '24 hours', '7d': '7 days', '30d': '30 days' };
const VIEWS = { charts: 'Charts', table: 'Table' };
const MEASURES = [
  { name: 'cpu', title: 'CPU', unit: 'percent' },
  { name: 'ram', title: 'Memory', unit: 'percent' },
  { name: 'disk', title: 'Disk', unit: 'percent' },
  { name: 'network', title: 'Network', unit: 'speed' },
  { name: 'temperature', title: 'Temperature', unit: 'degrees' },
  { name: 'latency', title: 'Time to reach Sentinel', unit: 'milliseconds' }
];

// The charts of a new server would be almost empty over a whole day.
const HOUR = 3_600_000;
const usualRange = ({ createdAt, lastSeen }, now) => (now - new Date(createdAt) < 3 * HOUR && now - new Date(lastSeen) < HOUR ? '1h' : '24h');

function describeAvailability(availability) {
  const percent = availability * 100;
  if (percent >= 99.95) return 'It reported all the time.';
  return `It reported ${percent < 1 ? 'less than 1' : percent.toFixed(percent > 99 ? 1 : 0)}% of the time.`;
}

function HistoryTable({ history, measures }) {
  const timeOf = history.range === '1h' ? formatTime : formatMoment;
  return (
    <div className="max-h-[36rem] overflow-auto border-y border-line" role="region" aria-label="Readings as a table" tabIndex={0}>
      <table className="w-full text-right whitespace-nowrap tabular-nums">
        <thead className="sticky top-0 bg-page">
          <tr>
            <th scope="col" className="py-2 pr-6 text-left font-semibold">Time</th>
            {measures.map(({ name, title }) => <th key={name} scope="col" className="py-2 pl-6 font-semibold last:pr-4">{title}</th>)}
          </tr>
        </thead>
        <tbody>
          {history.points.toReversed().map((point) => (
            <tr key={point.time} className="border-t border-line">
              <th scope="row" className="py-1.5 pr-6 text-left font-normal">{timeOf(point.time)}</th>
              {measures.map(({ name, unit }) => <td key={name} className="py-1.5 pl-6 last:pr-4">{formatValue(point[name], unit)}</td>)}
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
  const now = useNow();
  const range = RANGES[params.get('range')] ? params.get('range') : usualRange(server, now);
  const { data: history, error, isPlaceholderData } = useHistory(server.id, range);

  const chooseRange = (next) => {
    setHover(null);
    setParams({ range: next }, { replace: true });
  };
  const measures = MEASURES.filter(({ name }) => history?.points.some((point) => Number.isFinite(point[name])));
  const limitOf = (name) => server.factors.find(({ key }) => key === name)?.warning;

  return (
    <section aria-labelledby="history" className="border-t border-line pt-8 pb-10">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h2 id="history" className="mr-auto text-2xl">History</h2>
        <div className="flex flex-wrap gap-3 print:hidden">
          <Segments label="Time" options={RANGES} value={range} onChange={chooseRange} />
          <Segments label="Show as" options={VIEWS} value={view} onChange={setView} />
        </div>
      </div>
      {history ? (
        <div className={isPlaceholderData ? 'opacity-60' : undefined} aria-busy={isPlaceholderData}>
          <p className="mt-2 mb-7 max-w-3xl text-muted">
            <strong className="text-ink">{measures.length ? describeAvailability(history.availability) : 'It did not report in this time.'}</strong>
            {measures.length && view === 'charts' ? ' Each line is the average, and the light area above it reaches up to the highest reading. Where a line stops, nothing was reported.' : null}
          </p>
          {measures.length && view === 'charts' ? (
            <div className="grid gap-x-12 gap-y-9 lg:grid-cols-2 print:grid-cols-2">
              {measures.map((measure) => <TimeChart key={measure.name} {...measure} history={history} limit={limitOf(measure.name)} hover={hover} onHover={setHover} />)}
            </div>
          ) : null}
          {measures.length && view === 'table' ? <HistoryTable history={history} measures={measures} /> : null}
        </div>
      ) : error ? <p className="mt-4 text-bad-text">{error.message}</p> : <Loading />}
    </section>
  );
}
