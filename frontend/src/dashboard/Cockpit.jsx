import { useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Button, { linkClass } from '../components/Button.jsx';
import Glide from '../components/Glide.jsx';
import Pill from '../components/Pill.jsx';
import Ridge from '../components/Ridge.jsx';
import Stage, { glass, MOST_RACKS, Why } from '../components/Stage.jsx';
import { decide } from '../lib/decide.js';
import { formatValue } from '../lib/format.js';
import { PRACTICE } from '../lib/practice.js';
import { assess, ownLimits } from '../lib/score.js';
import useUsual from '../lib/useUsual.js';
import { byUrgency } from '../lib/words.js';
import { useHistory } from '../queries.js';
import Fleet from './Fleet.jsx';

const number = (value) => formatValue(value, 'number');

// The risk of the last hour, beside the score.
function Recent({ server }) {
  const { data } = useHistory(server.id, '1h');
  const risks = useMemo(() => data?.points.map((point) => assess(point, ownLimits(server)).risk) ?? [], [data, server]);
  const known = risks.filter(Number.isFinite);
  if (known.length < 2) return null;
  return (
    <div className="w-36 text-right text-[0.9375rem] text-muted">
      <Ridge risks={risks} className="h-14 w-full" />
      <span className="mt-1 block">last hour, up to {Math.max(...known)}</span>
    </div>
  );
}

// The chosen server in short: its score, what it comes from, and what each fix would do.
function Inspector({ server, real, fault, onTry }) {
  const { kind, title, reason, options } = decide(server, useUsual(real).usual);
  return (
    <section aria-label="In short" className={`p-5 ${glass}`} style={{ '--risk': (server.risk ?? 0) / 100 }}>
      <h2 className="text-lg leading-tight font-semibold wrap-anywhere">Risk of {server.name}</h2>
      {server.risk === null ? <p className="mt-2"><Pill state={server.status} /><span className="mt-3 block text-muted">{server.cause}. {server.recommendation}</span></p> : (
        <>
          <div className="mt-1 flex items-end justify-between gap-4">
            <strong className="swells text-[5.75rem] short:text-[4.25rem] leading-[0.95] font-[850]"><Glide value={server.risk} format={number} /></strong>
            {fault ? null : <Recent server={real} />}
          </div>
          <p className="mt-2 flex items-center justify-between gap-3"><Pill state={server.status} /><span className="text-muted">of 100</span></p>
          <div data-tour="why" className="mt-4 short:mt-2">
            <Why factors={server.factors} />
          </div>
          <div className="mt-4 short:mt-2">
            <h3 className="font-semibold">{kind !== 'wait' ? 'Risk after each fix' : fault?.fix ? 'That would work' : title}</h3>
            {kind === 'wait' ? <p className="mt-1 text-muted">{fault?.fix ? `The risk would fall to ${server.risk}.` : reason}</p> : (
              <ul className="mt-1">
                {options.map((option, index) => (
                  <li key={option.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 py-1.5 leading-snug short:py-0.5">
                    <span>{option.title}</span>
                    <strong className="text-lg">{option.riskAfter}</strong>
                    <Button look={index ? 'plain' : 'primary'} onClick={() => onTry(option)} aria-label={`Try: ${option.title}`} className="px-3">Try</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {fault ? null : <p className="mt-3 short:mt-1.5"><Link to={`/decisions?server=${server.id}`} className={linkClass}>How this was decided</Link></p>}
        </>
      )}
    </section>
  );
}

// Lets a visitor see what a failure looks like, without one.
function Breaker({ name, fault, onStart, onStop }) {
  return (
    <section aria-label="Simulate a failure" className={`flex flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3 xl:max-[90rem]:gap-x-3 xl:max-[90rem]:text-[0.9375rem] ${glass}`}>
      <p className="min-w-44 leading-snug xl:max-[90rem]:min-w-36">
        <strong className="font-semibold">Break {name}</strong>
        <span className="block text-muted">{fault ? (fault.fix ? 'Simulation, with the fix made' : `Simulation, minute ${fault.minute}`) : 'Only a simulation.'}</span>
      </p>
      <div className="flex flex-wrap gap-2 xl:max-[90rem]:gap-1.5">
        {Object.entries(PRACTICE).map(([key, { title }]) => <Button key={key} look="break" aria-pressed={fault?.key === key} onClick={() => onStart(key)} className="px-3 xl:max-[90rem]:px-2.5">{title}</Button>)}
        <Button onClick={onStop} disabled={!fault} className="px-3">Stop</Button>
      </div>
    </section>
  );
}

// The top of the live page: all servers as a 3D model, between their list and the
// chosen one. "play" holds the failure that is simulated on the chosen server, if any.
export default function Cockpit({ servers, selected, play, title, text, note, actions }) {
  const { fault, shown, start, tryFix, stop } = play;
  const navigate = useNavigate();
  const { search } = useLocation();
  const all = useMemo(() => servers.map((server) => (server.id === shown.id ? shown : server)), [servers, shown]);
  const drawn = useMemo(() => {
    const urgent = all.toSorted(byUrgency).slice(0, MOST_RACKS);
    return urgent.some(({ id }) => id === shown.id) ? urgent : [...urgent.slice(0, -1), shown];
  }, [all, shown]);

  return (
    <>
      <Stage
        servers={drawn}
        shown={shown}
        onSelect={(id) => navigate({ pathname: `/servers/${id}`, search })}
        title={title}
        text={text}
        list={<Fleet servers={all} selected={shown} fault={fault} />}
        side={<Inspector server={shown} real={selected} fault={fault} onTry={tryFix} />}
        bar={shown.risk === null ? null : <Breaker name={selected.name} fault={fault} onStart={start} onStop={stop} />}
      />
      {note || actions || servers.length > MOST_RACKS ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-line px-4 py-3 text-muted xl:px-7">
          {actions}
          <p>{note}{servers.length > MOST_RACKS ? ` The hall shows the ${MOST_RACKS} most urgent of ${servers.length} servers.` : ''}</p>
        </div>
      ) : null}
    </>
  );
}
