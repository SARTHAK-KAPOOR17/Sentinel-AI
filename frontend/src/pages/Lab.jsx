import { useEffect, useMemo, useState } from 'react';
import Button from '../components/Button.jsx';
import Curve from '../components/Curve.jsx';
import Explain from '../components/Explain.jsx';
import Hall from '../components/Hall.jsx';
import HeatMap from '../components/HeatMap.jsx';
import Page from '../components/Page.jsx';
import Panel, { rowsClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import Points from '../components/Points.jsx';
import Segments from '../components/Segments.jsx';
import { formatValue } from '../lib/format.js';
import { LENGTH, PRACTICE, practiceServer } from '../lib/practice.js';
import { toRack } from '../lib/rack.js';
import { assess, RULES } from '../lib/score.js';
import { useServers } from '../queries.js';

const VIEW = { pos: [0.7, 1.65, 4.85], look: [0, 1.3, 1.5] };
// An hour passes in about 20 seconds.
const PACE = 340;
const PRESETS = {
  Quiet: { cpu: 18, ram: 42, disk: 40, temperature: 46 },
  'Busy but fine': { cpu: 68, ram: 62, disk: 48, temperature: 64 },
  'Almost out of memory': { cpu: 40, ram: 94, disk: 48, temperature: 55 },
  'Full disk': { cpu: 22, ram: 48, disk: 96, temperature: 48 }
};
const TITLES = Object.fromEntries(Object.entries(PRACTICE).map(([key, { title }]) => [key, title]));

function Verdict({ server }) {
  return (
    <div style={{ '--risk': server.risk / 100 }}>
      <p className="flex items-end gap-4"><strong className="swells text-[4rem] leading-[0.95] font-[850]">{server.risk}</strong><span className="pb-1"><Pill state={server.status} /></span></p>
      <ul className={`mt-4 ${rowsClass}`}>
        {server.factors.toSorted((a, b) => Object.keys(RULES).indexOf(a.key) - Object.keys(RULES).indexOf(b.key)).map((factor) => (
          <li key={factor.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-3 py-2.5">
            <span>{factor.label} <span className="text-muted">{formatValue(factor.reading, factor.unit)}</span></span>
            <Points score={factor.score} />
            <span className="text-right text-muted">{factor.score}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.9375rem] text-muted">Points from 0 to 100. The highest one is the risk.</p>
    </div>
  );
}

function Rack({ server }) {
  const racks = useMemo(() => [toRack(server)], [server]);
  return <Hall racks={racks} selectedId={server.id} view={VIEW} tools="right-2 bottom-2" className="relative h-[26rem] rounded-[10px] lg:h-[32rem]" />;
}

// A made-up failure, played minute by minute.
function Practice() {
  const [key, setKey] = useState('leak');
  const [minute, setMinute] = useState(0);
  const [isPlaying, setPlaying] = useState(false);
  const runs = isPlaying && minute < LENGTH;
  useEffect(() => {
    if (!runs) return undefined;
    const timer = setTimeout(() => setMinute(minute + 1), PACE);
    return () => clearTimeout(timer);
  }, [runs, minute]);
  const server = useMemo(() => practiceServer(key, minute), [key, minute]);
  const { text, lesson } = PRACTICE[key];
  const firstWarning = useMemo(() => Array.from({ length: LENGTH + 1 }, (_, at) => at).find((at) => practiceServer(key, at).status !== 'Healthy'), [key]);

  const change = (next) => {
    setKey(next);
    setMinute(0);
    setPlaying(false);
  };
  const play = () => {
    if (minute >= LENGTH) setMinute(0);
    setPlaying(!runs);
  };
  return (
    <Panel data-tour="practice" title="Practise a failure" text="Made up, and only in your browser. No real server is touched.">
      <div className="grid gap-10 lg:grid-cols-[22rem_minmax(0,1fr)_minmax(0,1fr)]">
        <Rack server={server} />
        <div>
          <Segments label="Failure" options={TITLES} value={key} onChange={change} />
          <p className="mt-6 text-lg">{text}</p>
          <div className="mt-5 flex items-center gap-4">
            <Button look="primary" onClick={play} className="w-24">{runs ? 'Pause' : minute >= LENGTH ? 'Again' : 'Play'}</Button>
            <input type="range" aria-label="Minute" min="0" max={LENGTH} value={minute} aria-valuetext={`Minute ${minute}: risk ${server.risk}, ${server.status}`} onChange={({ target }) => { setPlaying(false); setMinute(Number(target.value)); }} className="h-6 min-w-0 flex-1" />
            <span className="w-16 text-right">{minute} min</span>
          </div>
          <p className="mt-6 min-h-20">{minute >= firstWarning ? <><strong>What to learn:</strong> {lesson}</> : <span className="text-muted">Nothing is wrong yet. Keep watching.</span>}</p>
        </div>
        <Verdict server={server} />
      </div>
    </Panel>
  );
}

// Any readings, scored like those of a real server.
function Build() {
  const servers = useServers().data ?? [];
  const reporting = servers.filter(({ factors }) => factors.length);
  const [values, setValues] = useState(PRESETS['Busy but fine']);
  const [key, setKey] = useState('cpu');
  const server = useMemo(() => ({ id: 'built', name: 'Your server', ...values, ...assess(values) }), [values]);
  const factor = server.factors.find((one) => one.key === key);
  const copy = ({ factors }) => setValues({ ...PRESETS.Quiet, ...Object.fromEntries(factors.map(({ key: name, reading }) => [name, Math.round(reading)])) });
  const name = factor.label === 'CPU' ? 'CPU' : factor.label.toLowerCase();
  return (
    <>
      <section aria-label="Your server" className="grid gap-10 lg:grid-cols-[22rem_minmax(0,1fr)_minmax(0,1fr)]">
        <Rack server={server} />
        <div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([title, preset]) => <Button key={title} onClick={() => setValues(preset)} className="px-3.5">{title}</Button>)}
            {reporting.slice(0, 2).map((one) => <Button key={one.id} onClick={() => copy(one)} className="px-3.5">Copy {one.name}</Button>)}
          </div>
          <div className="mt-6 grid gap-2">
            {Object.entries(RULES).map(([one, { label, unit }]) => (
              <label key={one} className={`grid grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-4 border-l-4 py-1.5 pl-3 ${one === key ? 'border-accent' : 'border-transparent'}`}>
                <span>{label}</span>
                <input type="range" min="0" max="100" value={values[one]} onFocus={() => setKey(one)} onChange={({ target }) => { setKey(one); setValues({ ...values, [one]: Number(target.value) }); }} className="h-6 w-full" />
                <output className="text-right font-semibold">{formatValue(values[one], unit)}</output>
              </label>
            ))}
          </div>
        </div>
        <Verdict server={server} />
      </section>
      <Panel title={`How risk changes with ${name} alone`}>
        <Curve limits={factor} reading={factor.reading} height="h-64" hasLabels unit={factor.unit === 'degrees' ? '°' : '%'} />
        <Explain title="Why is the line flat at first?">
          <p>Ordinary use is no problem, so it gives few points. The dot is your server. Touch another slider to see its line.</p>
        </Explain>
      </Panel>
      <Panel title="How two readings combine" text="Every square is a server, scored by the rules. The white line is where a warning begins, and the ring is your server.">
        <HeatMap values={values} />
        <Explain title="Why does the line have a corner?">
          <p>The reading closest to trouble decides alone. A server with a full disk is in trouble, however idle its processor is. An average would hide that.</p>
        </Explain>
      </Panel>
    </>
  );
}

export default function Lab() {
  return (
    <Page tab="Lab" title="Build a server, and see how it scores." text="Move a slider. The same rules that judge your real servers answer at once.">
      <Build />
      <Practice />
    </Page>
  );
}
