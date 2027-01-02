import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import * as api from '../api.js';
import { SOURCE_URL } from '../api.js';
import { decide } from '../lib/decide.js';
import { formatValue } from '../lib/format.js';
import { FAILING, practiceHall } from '../lib/practice.js';
import { toRack } from '../lib/rack.js';
import { WARNING_SCORE } from '../lib/score.js';
import { byUrgency } from '../lib/words.js';
import { setUser, useAction, useDemo, useOptions } from '../queries.js';
import { buttonClass } from './Button.jsx';
import { FormError } from './Form.jsx';
import Hall from './Hall.jsx';
import Pill from './Pill.jsx';
import Ridge from './Ridge.jsx';

// One made-up failure, told while the visitor scrolls. The rules that real servers are
// judged by decide what happens when. After the last bad minute comes the fix.
const WORST = 56;
const LAST = 72;
const hallAt = (step) => practiceHall('leak', step <= WORST ? step : 0);
const failingAt = (step) => hallAt(step).find(({ id }) => id === FAILING);
const RISKS = Array.from({ length: LAST + 1 }, (_, step) => failingAt(step).risk);
const WARNED = RISKS.findIndex((risk) => risk >= WARNING_SCORE);

// The place in the story (0 to 1), and the minute that is shown there.
const MINUTES = [[0, WORST], [0.08, WORST], [0.15, 0], [0.27, 6], [0.52, WORST], [0.84, WORST], [0.95, LAST], [1, LAST]];
// The same for the camera: where it stands, what it looks at, and how far the picture moves aside.
const CAMERA = [
  [0, [2.2, 0.8, 6.9], [0, 1.7, 1], 0.23],
  [0.08, [1.8, 0.95, 7.4], [0, 1.6, 1], 0.23],
  [0.17, [-1.2, 2.3, 10.6], [0.2, 1.15, 0], 0.2],
  [0.3, [-0.5, 2.1, 10], [0.4, 1.2, 0], 0.2],
  [0.48, [2.6, 1.5, 7], [0.6, 1.35, 0], 0.22],
  [0.57, [1, 1.5, 7], [0, 1.36, 1.5], 0.21],
  [0.82, [-1, 1.6, 7], [0, 1.36, 1.5], 0.21],
  [0.93, [-3.3, 3.3, 10], [0.4, 0.9, -0.4], 0.18],
  [1, [-4.6, 4.7, 11.5], [0.1, 0.4, -1], 0.16]
];
const CHAPTERS = { open: [0, 0.07], calm: [0.12, 0.25], climb: [0.28, 0.5], why: [0.53, 0.67], fix: [0.7, 0.83], after: [0.87, 1.01] };
const NARROW = '(width < 56.25rem)';

const blend = (from, to, share) => (Array.isArray(from) ? from.map((value, i) => blend(value, to[i], share)) : from + (to - from) * share);
function between(stops, place) {
  const next = Math.max(1, stops.findIndex(([at]) => at >= place));
  const [from, to] = [stops[next - 1], stops[next]];
  const share = Math.min(1, Math.max(0, (place - from[0]) / (to[0] - from[0])));
  return from.slice(1).map((value, i) => blend(value, to[i + 1], share));
}

function usePlace(box) {
  const [place, setPlace] = useState(0);
  useEffect(() => {
    // Opening the next page scrolls too, when this one is already gone.
    const update = () => {
      if (!box.current) return;
      const { top, height } = box.current.getBoundingClientRect();
      setPlace(Math.round(Math.min(1, Math.max(0, -top / Math.max(1, height - window.innerHeight))) * 1000) / 1000);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [box]);
  return place;
}

// The risk so far, along the lower edge of the screen.
function Trace({ step }) {
  const risks = useMemo(() => RISKS.slice(0, step + 1), [step]);
  return (
    <div className="absolute inset-x-0 bottom-0 h-[15svh]" aria-hidden="true">
      <Ridge risks={risks} length={LAST} />
      <span className="absolute left-[clamp(1.25rem,5vw,5rem)] -translate-y-full text-[0.9375rem] text-muted" style={{ top: `${100 - WARNING_SCORE}%` }}>A warning begins at {WARNING_SCORE}</span>
    </div>
  );
}

// Beside the hall, the first chapter keeps to its half, left of the server in trouble.
function Chapter({ name, place, isFirst = false, children }) {
  const [from, to] = CHAPTERS[name];
  const isOn = place >= from && place < to;
  return (
    <div
      className={`absolute left-[clamp(1.25rem,5vw,5rem)] transition-[opacity,translate,visibility] duration-500 max-[56.24rem]:bottom-[17svh] ${isFirst ? 'w-[min(50rem,calc(100%-2.5rem))] min-[56.25rem]:w-[min(54rem,47vw)] min-[56.25rem]:top-1/2 min-[56.25rem]:-translate-y-1/2' : `w-[min(31rem,calc(100%-2.5rem))] min-[56.25rem]:top-[min(17rem,28svh)] ${isOn ? '' : 'translate-y-6'}`} ${isOn ? '' : 'invisible opacity-0'}`}
    >
      {children}
    </div>
  );
}
const CHAPTER_TITLE = 'wide text-[clamp(2rem,4.2vw,4.1rem)] leading-none font-extrabold';
const CHAPTER_TEXT = 'mt-3 text-[1.0625rem] text-[#d9d2f3] min-[56.25rem]:mt-5 min-[56.25rem]:text-[1.1875rem]';

function Bars({ rows, color }) {
  return (
    <ul className="mt-3 min-[56.25rem]:mt-6">
      {rows.map(([name, share, value]) => (
        <li key={name} className="py-1 font-semibold min-[56.25rem]:py-1.5">
          <span className="flex justify-between gap-4"><span>{name}</span><span>{value}</span></span>
          <span className={`mt-1 block h-2 rounded-r ${color}`} style={{ width: `${Math.max(2, share)}%` }} />
        </li>
      ))}
    </ul>
  );
}

function Failure({ start }) {
  const box = useRef(null);
  const place = usePlace(box);
  const [isNarrow] = useState(() => window.matchMedia(NARROW).matches);
  const step = Math.round(between(MINUTES, place)[0]);
  const servers = useMemo(() => hallAt(step), [step]);
  const racks = useMemo(() => servers.map(toRack), [servers]);
  const view = useMemo(() => {
    const [pos, look, aside] = between(CAMERA, place);
    return { pos, look, x: isNarrow ? 0 : aside, y: isNarrow ? -0.12 : 0 };
  }, [place, isNarrow]);
  const failing = servers.find(({ id }) => id === FAILING);
  const worst = useMemo(() => failingAt(WORST), []);
  const fixes = useMemo(() => decide(worst).options, [worst]);
  // The server in trouble steps forward when the story is about it alone.
  const isForward = place < 0.09 || (place >= 0.52 && place < 0.86);

  return (
    <section ref={box} aria-label="A made-up failure, played as you scroll" className="h-[720vh]">
      <div className="sticky top-0 isolate h-svh overflow-hidden">
        <Hall racks={racks} selectedId={isForward ? FAILING : null} view={view} hasBackdrop className="absolute inset-0 -z-20" />
        <div className="shade absolute inset-0 -z-10" />
        <Chapter name="open" place={place} isFirst>
          <h1 className="wide text-[clamp(2.7rem,min(7.4vw,13svh),7.4rem)] leading-[0.98] min-[56.25rem]:text-[clamp(2.7rem,min(6.7vw,13svh),7.4rem)] font-extrabold">Catch the failure before your users do.</h1>
          <p className="mt-5 max-w-[36rem] text-xl text-[#d9d2f3]">Sentinel watches real machines, scores how close each one is to trouble, and says what to do about it.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-muted">{start}<span>or scroll to see how this one failed</span></div>
        </Chapter>
        <Chapter name="calm" place={place}>
          <h2 className={CHAPTER_TITLE}>An hour earlier, all is quiet.</h2>
          <p className={CHAPTER_TEXT}>Each rack is a server, and each row of lights is one of its readings. The small marks show where trouble begins.</p>
        </Chapter>
        <Chapter name="climb" place={place}>
          <h2 className={CHAPTER_TITLE}>Then memory starts to climb.</h2>
          <p className={CHAPTER_TEXT}>A process keeps asking for more and gives nothing back. The colours are those of a thermal camera: the hotter a rack, the closer it is to failing.</p>
        </Chapter>
        <Chapter name="why" place={place}>
          <h2 className={CHAPTER_TITLE}>It says why.</h2>
          <p className={CHAPTER_TEXT}>Each reading gets points by rules that anyone can check. The highest one decides the score.</p>
          <Bars color="bg-heat" rows={worst.factors.map(({ label, reading, unit, score }) => [`${label} ${formatValue(reading, unit)}`, score, `${score} points`])} />
        </Chapter>
        <Chapter name="fix" place={place}>
          <h2 className={CHAPTER_TITLE}>It compares the fixes.</h2>
          <p className={CHAPTER_TEXT}>Each one is scored as if it had been made. The best one is on top.</p>
          <Bars color="bg-series" rows={fixes.map(({ title, riskAfter }) => [title, riskAfter, `${worst.risk} to ${riskAfter}`])} />
        </Chapter>
        <Chapter name="after" place={place}>
          <h2 className={CHAPTER_TITLE}>One restart, and it is calm again.</h2>
          <p className={CHAPTER_TEXT}>The score fell from {worst.risk} to {RISKS.at(-1)}. The alert closes by itself, and the history keeps what happened.</p>
        </Chapter>
        <div className={`absolute top-19 left-[clamp(1.25rem,5vw,5rem)] flex items-center gap-6 transition-opacity min-[56.25rem]:top-[min(6.25rem,10svh)] ${place > 0.12 ? '' : 'opacity-0'}`} style={{ '--risk': failing.risk / 100 }} aria-hidden="true">
          <strong className="swells text-[3.25rem] leading-[0.95] font-black min-[56.25rem]:text-[min(7.5rem,13svh)]">{failing.risk}</strong>
          <span className="leading-snug">{failing.name}<span className="flex gap-1"><Pill state={failing.status} />{step >= WARNED && step <= WORST ? <span>since {Math.max(1, step - WARNED)} min</span> : null}</span></span>
        </div>
        <Trace step={step} />
      </div>
    </section>
  );
}

const WIDTH = 'mx-auto max-w-[90rem] px-[clamp(1.25rem,5vw,5rem)] pt-24 sm:pt-36';
const TITLE = 'wide max-w-[17ch] text-[clamp(2.3rem,5.4vw,5.25rem)] leading-none font-extrabold';

// The servers of the demo, as they are at this moment.
function RealServers() {
  const servers = useDemo().data?.servers;
  if (!servers?.length) return null;
  return (
    <section className={`grid items-center gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] ${WIDTH}`}>
      <div>
        <h2 className="wide text-[clamp(2.3rem,4.3vw,4.2rem)] leading-none font-extrabold">Real machines, right now.</h2>
        <p className="mt-6 max-w-[34rem] text-muted">A small program on each machine measures it every ten seconds. {servers.length === 1 ? 'This is the server of the public demo' : 'These are the servers of the public demo'}, at this moment.</p>
      </div>
      <ul className="grid min-h-60 content-center gap-2">
        {servers.toSorted(byUrgency).slice(0, 4).map((server) => (
          <li key={server.id} className="flex items-center justify-between gap-4 rounded-[10px] bg-surface px-5 py-3">
            <span><strong className="block">{server.name}</strong><Pill state={server.status} /></span>
            <strong className="swells text-5xl leading-none font-black" style={{ '--risk': (server.risk ?? 0) / 100 }}>{server.risk ?? '–'}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Measured by the load test. docs/load-test.md explains how.
const QUERIES = { before: 123_112, after: 2808 };
const STEPS = [
  ['Measure', '#5b45d6', 'A Python program on each machine reads its CPU, memory, disk and temperature.'],
  ['Receive', '#b32c9b', 'Node.js checks every value and keeps it in PostgreSQL.'],
  ['Judge', '#f5533a', 'Clear rules turn the readings into one score, and open an alert if needed.'],
  ['Show', '#ffc561', 'A WebSocket brings it to every open page, and the hall changes colour.']
];

export default function Story() {
  const { demo } = useOptions();
  const open = useAction(api.openDemo, setUser);
  const look = `${buttonClass('primary')} min-h-13 px-6 text-lg`;
  const start = demo ? <button type="button" onClick={() => open.mutate()} disabled={open.isPending} className={look}>Open the live demo</button> : <Link to="/sign-up" className={look}>Create an account</Link>;
  return (
    <div className="dark relative bg-page text-[1.1875rem] text-ink">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-[clamp(1.25rem,5vw,5rem)] py-4">
        <span className="wide text-xl font-extrabold">Sentinel</span>
        <Link to="/login" className={`${buttonClass()} pointer-events-auto fixed top-4 right-[clamp(1.25rem,5vw,5rem)] bg-page text-base`}>Sign in</Link>
      </header>
      {open.error ? <div className="fixed inset-x-4 top-20 z-20 mx-auto max-w-md"><FormError error={open.error} /></div> : null}
      <Failure start={start} />
      <RealServers />
      <section className={WIDTH}>
        <h2 className={TITLE}>The first version asked too much.</h2>
        <div className="mt-8 grid max-w-[66rem] gap-x-16 gap-y-4 text-muted md:grid-cols-2">
          <p>Every open page asked the database again and again, although most of the answers had not changed. With 100 people at once, that was a lot of work for nothing.</p>
          <p>Now Redis keeps what is read often. The database gets 44 times fewer questions, and each page opens in less time.</p>
        </div>
        <dl className="mt-12 grid gap-6">
          {[['Database queries in the load test, before', QUERIES.before, 'bg-wash'], ['The same test now', QUERIES.after, 'bg-heat text-[#1c0716]']].map(([name, value, color]) => (
            <div key={name}>
              <dt className="mb-1.5">{name}</dt>
              <dd className="flex items-center gap-5"><span className={`flex h-26 items-center rounded-r-lg ${color}`} style={{ width: `${(value / QUERIES.before) * 100}%` }}>{value === QUERIES.before ? <b className="wide pl-6 text-[clamp(2rem,4vw,3.25rem)] font-extrabold">{value.toLocaleString('en-US')}</b> : null}</span>{value === QUERIES.before ? null : <b className="wide text-[clamp(2rem,4vw,3.25rem)] font-extrabold">{value.toLocaleString('en-US')}</b>}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={WIDTH}>
        <h2 className={TITLE}>From a machine to your screen, every ten seconds.</h2>
        <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([name, color, text]) => <li key={name} className="border-t-4 pt-5" style={{ borderColor: color }}><h3 className="widish text-[1.625rem] font-bold">{name}</h3><p className="mt-1.5 text-muted">{text}</p></li>)}
        </ol>
      </section>
      <section className={`${WIDTH} pb-20`}>
        <h2 className={TITLE}>Your turn to look around.</h2>
        <div className="mt-9">{start}</div>
        <p className="mt-14 max-w-[46rem] text-base text-muted">The failure above is made up, and scored by the same rules as real servers. The demo shows real readings.</p>
        <nav aria-label="More" className="mt-2 flex flex-wrap gap-x-7 text-base text-muted">
          <a href={SOURCE_URL} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Source code on GitHub</a>
          <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Privacy</Link>
        </nav>
      </section>
    </div>
  );
}
