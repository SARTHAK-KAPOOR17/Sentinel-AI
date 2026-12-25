import Glide from '../components/Glide.jsx';
import { formatValue } from '../lib/format.js';
import { summarize } from '../lib/summary.js';

const number = (value) => formatValue(value, 'number');
const percent = (value) => formatValue(value, 'percent');
const CARDS = [
  { name: 'healthy', label: 'Healthy', format: number, edge: 'border-emerald-400/40' },
  { name: 'warning', label: 'Warning', format: number, edge: 'border-amber-400/40', color: 'text-warn' },
  { name: 'critical', label: 'Critical', format: number, edge: 'border-red-400/40', color: 'text-bad' },
  { name: 'offline', label: 'Offline', format: number },
  { name: 'health', label: 'Average health', format: percent },
  { name: 'cpu', label: 'Average CPU', format: percent },
  { name: 'ram', label: 'Average memory', format: percent },
  { name: 'highestRisk', label: 'Highest risk', format: number }
];

// The numbers over all servers, in one row.
export default function Summary({ servers }) {
  const summary = summarize(servers);
  return (
    <dl aria-label="All servers" className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-6 xl:grid-cols-8">
      {CARDS.map(({ name, label, format, edge = 'border-line', color }, index) => (
        <div key={name} className={`flex animate-rise flex-col justify-between gap-3 rounded-[18px] border bg-surface p-5 sm:p-6 xl:px-5 ${edge}`} style={{ animationDelay: `${index * 60}ms` }}>
          <dt className="text-sm font-bold text-muted xl:tracking-tight">{label}</dt>
          <dd className={`text-[1.9rem] leading-none font-bold tabular-nums ${color && summary[name] ? color : ''}`}>
            <Glide value={summary[name]} format={format} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
