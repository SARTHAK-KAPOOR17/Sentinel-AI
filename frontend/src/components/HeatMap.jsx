import { useMemo, useState } from 'react';
import { formatValue } from '../lib/format.js';
import { heatColor } from '../lib/heat.js';
import { assess, RULES, WARNING_SCORE } from '../lib/score.js';
import { Choice } from './Form.jsx';

const CELLS = 25;
const STEP = 100 / CELLS;
const KEYS = Object.keys(RULES);
const LABELS = KEYS.map((key) => RULES[key].label);
const valueOf = (cell) => (cell + 0.5) * STEP;
const SCALE = Array.from({ length: 40 }, (_, i) => (i / 39) * 100);

// Each square is a server with these two readings. All others stay as they are.
function score(values, across, up) {
  return Array.from({ length: CELLS }, (_, row) => Array.from({ length: CELLS }, (_, column) => assess({ ...values, [across]: valueOf(column), [up]: valueOf(CELLS - 1 - row) }).risk));
}

// The edge between squares below and above the limit.
function findEdge(map) {
  const isOver = (row, column) => map[row]?.[column] >= WARNING_SCORE;
  let path = '';
  map.forEach((risks, row) => risks.forEach((_, column) => {
    if (column && isOver(row, column) !== isOver(row, column - 1)) path += `M${column} ${row}v1`;
    if (row && isOver(row, column) !== isOver(row - 1, column)) path += `M${column} ${row}h1`;
  }));
  return path;
}

// How two readings decide together, as a map.
export default function HeatMap({ values }) {
  const [across, setAcross] = useState('cpu');
  const [up, setUp] = useState('ram');
  const [pointed, setPointed] = useState(null);
  const map = useMemo(() => score(values, across, up), [values, across, up]);
  const edge = useMemo(() => findEdge(map), [map]);
  const over = Math.round((map.flat().filter((risk) => risk >= WARNING_SCORE).length / CELLS ** 2) * 100);
  const choose = (set, other) => ({ target }) => {
    const key = KEYS[target.selectedIndex];
    // The same reading on both sides would be a line, so they change places.
    if (key === (set === setAcross ? up : across)) other(set === setAcross ? across : up);
    set(key);
  };
  const follow = ({ clientX, clientY, currentTarget }) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const cell = (share) => Math.min(CELLS - 1, Math.max(0, Math.floor(share * CELLS)));
    setPointed({ column: cell((clientX - left) / width), row: cell((clientY - top) / height) });
  };
  const inWords = pointed
    ? `${RULES[across].label} ${formatValue(valueOf(pointed.column), RULES[across].unit)} and ${RULES[up].label.toLowerCase()} ${formatValue(valueOf(CELLS - 1 - pointed.row), RULES[up].unit)}.`
    : 'of this map is above the warning line. Point at a square to read it.';
  return (
    <>
      <div className="flex flex-wrap gap-5">
        <div className="w-44"><Choice label="Across" options={LABELS} value={RULES[across].label} onChange={choose(setAcross, setUp)} /></div>
        <div className="w-44"><Choice label="Up" options={LABELS} value={RULES[up].label} onChange={choose(setUp, setAcross)} /></div>
      </div>
      <div className="mt-6 grid items-center gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] text-sm text-muted">
          <span className="flex flex-col justify-between pr-2 text-right" aria-hidden="true"><span>{formatValue(100, RULES[up].unit)}</span><span>{formatValue(0, RULES[up].unit)}</span></span>
          <div className="relative h-80 touch-pan-y sm:h-96" onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setPointed(null)}>
            <svg viewBox={`0 0 ${CELLS} ${CELLS}`} preserveAspectRatio="none" role="img" aria-label={`Risk for each pair of ${RULES[across].label} and ${RULES[up].label.toLowerCase()}. ${over}% of the pairs are above the warning line.`} className="size-full" shapeRendering="crispEdges">
              {map.map((risks, row) => risks.map((risk, column) => <rect key={`${row}-${column}`} x={column} y={row} width="1.02" height="1.02" fill={heatColor(risk)} />))}
              <path d={edge} fill="none" stroke="#fff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="absolute size-4 -translate-x-1/2 translate-y-1/2 rounded-full border-3 border-white bg-[#0c0820]" style={{ left: `${values[across]}%`, bottom: `${values[up]}%` }} aria-hidden="true" />
          </div>
          <span />
          <span className="mt-1 flex justify-between" aria-hidden="true"><span>{formatValue(0, RULES[across].unit)}</span><span>{formatValue(100, RULES[across].unit)}</span></span>
        </div>
        <div>
          <p className="min-h-32"><strong className="wide block text-5xl font-extrabold">{pointed ? map[pointed.row][pointed.column] : `${over}%`}</strong><span className="text-muted">{inWords}</span></p>
          <div className="flex h-3" aria-hidden="true">{SCALE.map((risk) => <span key={risk} className="flex-1" style={{ background: heatColor(risk) }} />)}</div>
          <p className="mt-1 flex justify-between text-sm text-muted" aria-hidden="true"><span>0</span><span>risk</span><span>100</span></p>
        </div>
      </div>
    </>
  );
}
