import { useId, useMemo } from 'react';
import { formatClock, formatMoment, formatTime, formatValue } from '../lib/format.js';
import { addBreaks, drawArea, drawBand, drawLine, findMarks, roundUp } from '../lib/plot.js';

const KEYS = { ArrowLeft: -1, ArrowRight: 1 };
const GRID = [1, 0.75, 0.5, 0.25, 0];
// Percentages and temperatures always have the same scale, so that charts can be compared.
const SCALES = { percent: 100, degrees: 100 };
const TIMES = { live: formatClock, '1h': formatTime, '24h': formatTime };
const percent = (share) => `${share * 100}%`;

// The numbers beside the chart: what they are divided by, and how they are written.
function describeAxis(unit, max) {
  if (unit === 'percent') return { divisor: 1, sign: '%' };
  if (unit === 'degrees') return { divisor: 1, name: '°C' };
  if (unit === 'milliseconds') return { divisor: 1, name: 'ms' };
  return max < 1000 ? { divisor: 1, name: 'KB/s' } : { divisor: 1000, name: 'MB/s' };
}

// Works out everything that depends only on the readings, and not on the pointer.
function draw(points, series, unit) {
  const columns = series.map((one) => ({
    ...one,
    averages: points.map((point) => point[one.name]),
    peaks: points.map((point) => point[`${one.name}Peak`])
  }));
  const all = columns.flatMap(({ averages, peaks }) => [...averages, ...peaks]).filter(Number.isFinite);
  const max = SCALES[unit] ?? roundUp(Math.max(0, ...all));
  // Several filled areas would hide each other.
  const isAlone = series.length === 1;
  return {
    max,
    lines: columns.map(({ averages, peaks, ...one }) => ({
      ...one,
      averages,
      line: drawLine(averages, max),
      area: isAlone ? drawArea(averages, max) : '',
      band: isAlone ? drawBand(averages, peaks, max) : ''
    }))
  };
}

// The same in words, below the chart: the present value, or a summary of the time.
function describe(points, { name, averages }, range, unit) {
  const measured = averages.filter(Number.isFinite);
  if (!measured.length) return 'not measured';
  if (range === 'live') return formatValue(measured.at(-1), unit);
  const average = measured.reduce((sum, value) => sum + value, 0) / measured.length;
  const highest = Math.max(...points.map((point) => point[`${name}Peak`]).filter(Number.isFinite));
  return `${formatValue(average, unit)} on average, at most ${formatValue(highest, unit)}`;
}

// The value of one step, and the highest one in it if it covers several readings.
function readPoint(point, name, unit) {
  const [value, peak] = [point[name], point[`${name}Peak`]];
  if (!Number.isFinite(value)) return { value: 'no reading' };
  return { value: formatValue(value, unit), peak: Number.isFinite(peak) ? `at most ${formatValue(peak, unit)}` : null };
}

function Row({ point, name, label, color, unit }) {
  const { value, peak } = readPoint(point, name, unit);
  return (
    <tr>
      <th scope="row" className="pr-4 text-left font-normal"><span className={`mr-2 inline-block size-2.5 rounded-full bg-current ${color}`} />{label}</th>
      <td className="text-right font-bold tabular-nums">{value}</td>
      {/* There is no room for it beside the pointer on a phone. */}
      {peak ? <td className="pl-3 text-right text-sm text-muted tabular-nums max-sm:hidden">{peak}</td> : null}
    </tr>
  );
}

function Tooltip({ point, time, lines, unit, max, position }) {
  return (
    <>
      <div className="absolute inset-y-0 border-l border-slate-300/70" style={{ left: percent(position) }} />
      {lines.map(({ name, color }) =>
        Number.isFinite(point[name]) ? (
          <span key={name} className={`absolute size-2.5 -translate-1/2 rounded-full border-2 border-white bg-current ${color}`} style={{ left: percent(position), top: percent(1 - Math.min(1, point[name] / max)) }} />
        ) : null
      )}
      <div className={`absolute top-1 z-10 w-max rounded-xl border border-slate-400/20 bg-slate-900/95 px-3.5 py-2.5 whitespace-nowrap shadow-xl ${position > 0.5 ? '-ml-3 -translate-x-full' : 'ml-3'}`} style={{ left: percent(position) }}>
        <p className="text-sm text-muted">{time}</p>
        <table><tbody>{lines.map((one) => <Row key={one.name} {...one} point={point} unit={unit} />)}</tbody></table>
      </div>
    </>
  );
}

// One or more measured values over time. The step under the pointer is up to the
// page, so that all its charts can show the same moment.
export default function Chart({ title, series, unit, history, hover, onHover, height = 'h-60' }) {
  const gradient = useId();
  const { range } = history;
  const points = useMemo(() => (range === 'live' ? addBreaks(history.points) : history.points), [history, range]);
  const { lines, max } = useMemo(() => draw(points, series, unit), [points, series, unit]);
  if (!points.length) return <p className={`grid place-items-center text-muted ${height}`}>No readings yet.</p>;

  const steps = points.length;
  const step = hover === null || hover >= steps ? null : hover;
  const timeOf = TIMES[range] ?? formatMoment;
  const axis = describeAxis(unit, max);
  const marks = findMarks({ ...history, points });
  const inWords = ({ name, label }) => `${label} ${Object.values(readPoint(points[step ?? steps - 1], name, unit)).filter(Boolean).join(', ')}`;

  const follow = ({ clientX, currentTarget }) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    onHover(Math.min(steps - 1, Math.max(0, Math.floor(((clientX - left) / width) * steps))));
  };
  const move = (event) => {
    if (event.key === 'Escape') return onHover(null);
    if (!KEYS[event.key]) return undefined;
    event.preventDefault();
    return onHover(Math.min(steps - 1, Math.max(0, (step ?? steps) + KEYS[event.key])));
  };

  return (
    <div>
      <div className="grid grid-cols-[2.75rem_1fr] text-sm text-muted">
        <div className={`relative text-right ${height}`} aria-hidden="true">
          {GRID.map((share) => (
            <span key={share} className="absolute right-2.5 -translate-y-1/2 tabular-nums" style={{ top: percent(1 - share) }}>
              {(share * max) / axis.divisor}{axis.sign}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${title} over time`}
          aria-valuemin={0}
          aria-valuemax={steps - 1}
          aria-valuenow={step ?? steps - 1}
          aria-valuetext={`${timeOf(points[step ?? steps - 1].time)}: ${lines.map(inWords).join('; ')}`}
          className={`relative touch-pan-y text-base text-ink ${height}`}
          onKeyDown={move}
          onBlur={() => onHover(null)}
          onPointerDown={follow}
          onPointerMove={follow}
          onPointerLeave={() => onHover(null)}
        >
          {GRID.map((share) => <div key={share} className="absolute inset-x-0 border-t border-dashed border-slate-700" style={{ top: percent(share) }} />)}
          {marks.map(({ position }) => <div key={position} className="absolute inset-y-0 border-l border-dashed border-slate-700" style={{ left: percent(position) }} />)}
          {/* Another range is drawn anew, from left to right. */}
          <svg key={range} viewBox={`0 0 ${steps} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full animate-draw overflow-visible" aria-hidden="true">
            {lines.map(({ name, color, line, area, band }) => (
              <g key={name} className={color}>
                <linearGradient id={`${gradient}${name}`} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0.55" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0.03" />
                </linearGradient>
                <path d={area} fill={`url(#${gradient}${name})`} />
                <path d={band} fill="currentColor" opacity="0.22" />
                <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </svg>
          {step === null ? null : <Tooltip point={points[step]} time={timeOf(points[step].time)} lines={lines} unit={unit} max={max} position={(step + 0.5) / steps} />}
        </div>
        <span className="mt-2 pr-2.5 text-right">{axis.name}</span>
        <div className="relative mt-2 h-5" aria-hidden="true">
          {marks.map(({ position, label }) => <span key={position} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: percent(position) }}>{label}</span>)}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-1 pl-8 text-slate-300">
        {lines.map((one) => (
          <li key={one.name} className="flex items-center gap-2">
            <span className={`relative h-0.5 w-4 shrink-0 bg-current after:absolute after:top-1/2 after:left-1/2 after:size-2 after:-translate-1/2 after:rounded-full after:border-2 after:border-current after:bg-surface ${one.color}`} />
            <span>{one.label} <strong className="tabular-nums">{describe(points, one, range, unit)}</strong></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
