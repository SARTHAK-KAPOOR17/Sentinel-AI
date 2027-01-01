import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import AlertList from '../components/AlertList.jsx';
import Button from '../components/Button.jsx';
import Explain from '../components/Explain.jsx';
import Loading from '../components/Loading.jsx';
import Page, { LoadError } from '../components/Page.jsx';
import Panel, { rowsClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import Ridge from '../components/Ridge.jsx';
import Segments from '../components/Segments.jsx';
import Stage, { glass, MOST_RACKS, Why } from '../components/Stage.jsx';
import WithServers from '../components/WithServers.jsx';
import Fleet from '../dashboard/Fleet.jsx';
import { formatMoment, formatTime, formatValue } from '../lib/format.js';
import { wantsLessMotion } from '../lib/motion.js';
import { canReplay, DAYS_KEPT, MINUTE, replayPath, serverAt, tellStory } from '../lib/replay.js';
import { RULES } from '../lib/score.js';
import { byUrgency } from '../lib/words.js';
import { useAlerts, useReplay } from '../queries.js';

const LENGTH = 120;
const DAY = 24 * 60 * MINUTE;
const isNear = (openedAt, time) => Math.abs(new Date(openedAt) - time) < 3 * 60 * MINUTE;
// How many milliseconds a minute of the past takes.
const PACES = { slow: 600, normal: 250, fast: 80 };
const MOST_SKIPPED = 10;
const SPEEDS = { slow: 'Slow', normal: 'Normal', fast: 'Fast' };
const MARKS = { quiet: ['●', 'text-good'], warn: ['▲', 'text-warn'], bad: ['■', 'text-bad'] };

function describe(server) {
  if (server.risk === null) return 'No readings arrived at this moment.';
  if (server.status === 'Healthy') return 'All readings are below their limits.';
  const [{ key, label, reading }] = server.factors;
  return `${label} is at ${formatValue(reading, RULES[key].unit)}.`;
}

// The chosen server as it was at that moment.
function Then({ server, time }) {
  return (
    <section aria-label="At this moment" className={`p-5 ${glass}`} style={{ '--risk': (server.risk ?? 0) / 100 }}>
      <p className="text-muted">Saved readings from</p>
      <p className="wide text-[2rem] leading-tight font-[750]">{formatMoment(time)}</p>
      <h2 className="mt-4 text-lg leading-tight font-semibold wrap-anywhere">Risk of {server.name}</h2>
      {server.risk === null ? <p className="mt-2 text-muted">It sent no readings at this moment.</p> : (
        <>
          <strong className="swells mt-1 block text-[5.75rem] leading-[0.95] font-[850] short:text-[4.25rem]">{server.risk}</strong>
          <p className="mt-2 flex items-center justify-between gap-3"><Pill state={server.status} /><span className="text-muted">of 100</span></p>
          <div className="mt-4 short:mt-2"><Why factors={server.factors} /></div>
        </>
      )}
    </section>
  );
}

// The two hours as a line of risk, with a slider to move through them.
function Timeline({ story, start, steps, minute, server, isPlaying, speed, onMove, onPlay, onSpeed, onCopy, copied }) {
  const last = steps - 1;
  const alerts = story.events.filter(({ isAlert }) => isAlert);
  return (
    <section aria-label="Timeline" data-tour="timeline" className={`w-full px-4 pt-3 pb-3.5 ${glass}`}>
      <div className="relative mx-2 h-16 short:h-12">
        <Ridge risks={story.risks} length={last} className="size-full opacity-45" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - (minute / last) * 100}% 0 0)` }} aria-hidden="true"><Ridge risks={story.risks} length={last} hasLimit={false} /></div>
        {alerts.map(({ minute: at, tone }, index) => <span key={index} aria-hidden="true" className={`absolute inset-y-0 border-l-2 ${tone === 'bad' ? 'border-bad' : 'border-warn'}`} style={{ left: `${(at / last) * 100}%` }} />)}
        <span aria-hidden="true" className="absolute -inset-y-1 -ml-px border-l-2 border-accent" style={{ left: `${(minute / last) * 100}%` }} />
      </div>
      <input
        type="range" aria-label="Moment" min="0" max={last} value={minute}
        aria-valuetext={`${formatTime(start + minute * MINUTE)}: ${server.risk === null ? 'no readings' : `risk ${server.risk}, ${server.status}`}`}
        onChange={({ target }) => onMove(Number(target.value))}
        className="mt-1 block h-6 w-full"
      />
      <div className="flex justify-between text-[0.9375rem] text-muted"><span>{formatTime(start)}</span><span>{formatTime(start + last * MINUTE)}</span></div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button look="primary" onClick={onPlay} className="w-24">{isPlaying ? 'Pause' : minute >= last ? 'Again' : 'Play'}</Button>
        <Segments label="Speed" options={SPEEDS} value={speed} onChange={onSpeed} />
        {alerts.length ? <Button onClick={() => onMove(Math.max(0, alerts[0].minute - 10), true)}>10 minutes before the alert</Button> : null}
        <Button onClick={onCopy}>{copied ?? 'Copy link'}</Button>
      </div>
    </section>
  );
}

// Plays one period. "first" is the minute at which it opens, and "address" changes when
// another moment is opened.
function Player({ address, servers, chosen, data, first, startsPlaying, linkTo, onSelect, children }) {
  const { steps } = data;
  const start = new Date(data.from).getTime();
  const [at, setAt] = useState(first);
  const [speed, setSpeed] = useState('normal');
  const [wantsPlay, setPlaying] = useState(() => startsPlaying && !wantsLessMotion());
  const [copied, setCopied] = useState(null);
  // Starts over without drawing the page anew, which would take the focus from a slider.
  const [opened, setOpened] = useState(address);
  if (opened !== address) {
    setOpened(address);
    setAt(first);
    setPlaying(startsPlaying && !wantsLessMotion());
  }
  const minute = Math.min(at, steps - 1);
  const isPlaying = wantsPlay && minute < steps - 1;
  useEffect(() => {
    if (!isPlaying) return undefined;
    const pace = PACES[speed];
    let last = performance.now();
    // A computer that cannot draw every minute in time skips some, so that the replay
    // takes as long everywhere. After a break, as in a hidden tab, it goes on slowly.
    const timer = setInterval(() => {
      const passed = Math.floor((performance.now() - last) / pace);
      if (passed < 1) return;
      last += passed * pace;
      setAt((now) => now + Math.min(passed, MOST_SKIPPED));
    }, pace / 4);
    return () => clearInterval(timer);
  }, [isPlaying, speed]);

  const past = useMemo(() => servers.map((server) => serverAt(server, data.servers[server.id], minute)), [servers, data, minute]);
  const shown = past.find(({ id }) => id === chosen.id);
  // The same racks all the time, so that none comes and goes while it plays.
  const drawn = useMemo(() => [shown, ...past.filter((server) => server !== shown)].slice(0, MOST_RACKS), [past, shown]);
  const story = useMemo(() => tellStory(chosen, data.servers[chosen.id], data), [chosen, data]);
  const isAtEnd = minute === steps - 1;

  const move = (to, plays = false) => {
    setAt(to);
    setPlaying(plays);
  };
  const copy = async () => {
    const params = new URLSearchParams({ from: data.from, at: new Date(start + minute * MINUTE).toISOString(), server: chosen.id });
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/replay?${params}`);
      setCopied('Copied');
    } catch {
      setCopied('Copying is not allowed here');
    }
    setTimeout(() => setCopied(null), 3000);
  };

  return (
    <Page
      tab="Replay"
      serverId={chosen.id}
      stage={(
        <Stage
          servers={drawn}
          shown={shown}
          hasLargeBar
          onSelect={onSelect}
          title={`Replay of ${chosen.name}`}
          text={isAtEnd ? story.summary : describe(shown)}
          list={<Fleet servers={past} selected={shown} linkTo={linkTo} />}
          side={<Then server={shown} time={start + minute * MINUTE} />}
          bar={(
            <Timeline
              {...{ story, start, steps, minute, isPlaying, speed, copied }}
              server={shown} onMove={move} onSpeed={setSpeed} onCopy={copy}
              onPlay={() => (isAtEnd ? move(0, true) : setPlaying(!isPlaying))}
            />
          )}
        />
      )}
    >
      <Panel title={`What happened to ${chosen.name}`} text={story.summary}>
        {story.events.length ? (
          <ol className={rowsClass}>
            {story.events.map(({ minute: when, tone, title, text }, index) => (
              <li key={index} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-3">
                <span className="font-semibold">{formatTime(start + when * MINUTE)}</span>
                <span><span className={`mr-2 text-xs ${MARKS[tone][1]}`} aria-hidden="true">{MARKS[tone][0]}</span>{title}{text ? <span className="block text-muted">{text}</span> : null}</span>
                <Button onClick={() => { move(when); window.scrollTo({ top: 0, behavior: wantsLessMotion() ? 'auto' : 'smooth' }); }} aria-label={`Show ${formatTime(start + when * MINUTE)}: ${title}`}>Show</Button>
              </li>
            ))}
          </ol>
        ) : null}
        <Explain title="Where does this come from?">
          <p>These are the readings that the server really sent, averaged for each minute and scored by the same rules and limits as on the live page. Nothing here is simulated or predicted.</p>
          <p>Sentinel does not know what somebody did to fix a problem. It only sees that the readings fell again.</p>
        </Explain>
      </Panel>
      {children}
    </Page>
  );
}

// A slider over everything that is still saved. Marks show where the alerts are, and it
// jumps to one that is close.
function Month({ alerts, now, moment, onChoose }) {
  const first = now - DAYS_KEPT * DAY;
  const [time, setTime] = useState(null);
  useEffect(() => {
    if (time === null) return undefined;
    // While somebody drags, only the date moves. The readings load after that.
    const timer = setTimeout(() => {
      // Not to one that is shown already. Otherwise nobody could move away from it.
      const near = alerts.find(({ openedAt }) => isNear(openedAt, time) && !isNear(openedAt, moment));
      onChoose(time, near);
      setTime(null);
    }, 500);
    return () => clearTimeout(timer);
  }, [time, moment, alerts, onChoose]);
  const value = time ?? moment;
  return (
    <div className="max-w-4xl">
      <div className="relative mx-2 h-8 border-b border-edge" aria-hidden="true">
        {alerts.map(({ id, openedAt, severity }) => <span key={id} className={`absolute inset-y-0 border-l-[3px] ${severity === 'critical' ? 'border-bad' : 'border-warn'}`} style={{ left: `${((new Date(openedAt) - first) / (now - first)) * 100}%` }} />)}
      </div>
      <input type="range" aria-label="Day and time" min={first} max={now} step={30 * MINUTE} value={value} aria-valuetext={formatMoment(value)} onChange={({ target }) => setTime(Number(target.value))} className="block h-6 w-full" />
      <div className="flex justify-between gap-4 text-muted"><span>{formatMoment(first)}</span><strong className="text-ink">{formatMoment(value)}</strong><span>Now</span></div>
    </div>
  );
}

function Replay({ servers }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const [now] = useState(() => Date.now());
  const list = useAlerts({});
  const alerts = useMemo(() => list.data?.pages.flat().filter((alert) => canReplay(alert, now)) ?? [], [list.data, now]);

  // Without an address, it opens the newest problem, or else the last two hours.
  const given = Date.parse(params.get('from'));
  const isGiven = given < now;
  const isWaiting = !isGiven && list.isPending;
  const newest = new URLSearchParams(alerts[0] ? replayPath(alerts[0]).split('?')[1] : '');
  const wanted = isGiven ? params : newest;
  const from = new Date(isGiven ? given : Date.parse(newest.get('from')) || now - LENGTH * MINUTE);
  from.setSeconds(0, 0);
  const isOver = from.getTime() + LENGTH * MINUTE < now;
  const replay = useReplay(isWaiting ? null : from.toISOString(), isOver);

  const ids = [params.get('server'), wanted.get('server')];
  const chosen = ids.map((id) => servers.find((server) => server.id === id)).find(Boolean) ?? servers.toSorted(byUrgency)[0];
  const choose = (time, alert) => {
    if (alert) return setParams(replayPath(alert).split('?')[1], { state: { play: true } });
    const begin = Math.min(time, now - LENGTH * MINUTE);
    return setParams({ from: new Date(begin).toISOString(), server: chosen.id });
  };
  const searchFor = (server) => {
    const next = new URLSearchParams(wanted);
    next.set('from', from.toISOString());
    next.set('server', server.id);
    return `?${next}`;
  };

  if (replay.error && !replay.data) return <LoadError title="This time cannot be replayed" error={replay.error} onRetry={replay.refetch} />;
  if (!replay.data) return <Loading />;
  const { data } = replay;
  const first = Math.round((Date.parse(wanted.get('at')) - new Date(data.from)) / MINUTE);
  return (
    <Player
      address={`${data.from} ${wanted.get('at')}`}
      servers={servers}
      chosen={chosen}
      data={data}
      first={Math.min(data.steps - 1, Math.max(0, first || 0))}
      startsPlaying={Boolean(state?.play)}
      linkTo={(server) => ({ search: searchFor(server) })}
      onSelect={(id) => setParams(searchFor({ id }), { replace: true })}
    >
      <Panel title="Choose another moment" text={`Readings are kept for ${DAYS_KEPT} days. The marks are alerts.`}>
        <Month alerts={alerts} now={now} moment={from.getTime()} onChoose={choose} />
      </Panel>
      <Panel title="Problems to replay">
        {alerts.length ? <AlertList alerts={alerts.slice(0, 20)} names={new Map(servers.map(({ id, name }) => [id, name]))} /> : <p className="text-muted">There was no alert in the last {DAYS_KEPT} days.</p>}
      </Panel>
    </Player>
  );
}

export default function ReplayPage() {
  return <WithServers page={Replay} title="What happened, and when" />;
}
