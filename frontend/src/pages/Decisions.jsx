import AlertList from '../components/AlertList.jsx';
import Page from '../components/Page.jsx';
import Panel from '../components/Panel.jsx';
import Points from '../components/Points.jsx';
import WithServers from '../components/WithServers.jsx';
import { decide } from '../lib/decide.js';
import { count, formatValue } from '../lib/format.js';
import { CRITICAL_SCORE, RULES, WARNING_SCORE } from '../lib/score.js';
import useChosen from '../lib/useChosen.js';
import useUsual from '../lib/useUsual.js';
import { byUrgency } from '../lib/words.js';
import { useAlerts } from '../queries.js';

const SIGNS = { act: ['■', 'text-bad', 'Act now'], plan: ['▲', 'text-warn', 'Act soon'], wait: ['●', 'text-good', 'Wait'] };

function Sign({ kind }) {
  const [sign, color, text] = SIGNS[kind];
  return <span className="whitespace-nowrap"><span className={`text-xs ${color}`} aria-hidden="true">{sign}</span> {text}</span>;
}

// The steps have an order, so they are numbered, with a line from one to the next.
function Step({ number, title, children }) {
  return (
    <li className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-5 pb-9 before:absolute before:top-9 before:bottom-0 before:left-[1.0625rem] before:border-l-2 before:border-line last:pb-0 last:before:hidden sm:gap-x-9">
      <span className="grid size-9 place-items-center rounded-full bg-wash font-semibold" aria-hidden="true">{number}</span>
      <div>
        <h3 className="pt-1 text-lg font-semibold">{title}</h3>
        <div className="mt-1.5">{children}</div>
      </div>
    </li>
  );
}

function Option({ title, note, risk, isChosen }) {
  return (
    <li className={`border-l-4 px-3.5 py-3 ${isChosen ? 'border-accent bg-surface' : 'border-transparent'}`}>
      <span className="flex justify-between gap-4"><span>{title}{isChosen ? <strong className="text-accent"> (chosen)</strong> : null}</span><strong>{risk}</strong></span>
      <span className="my-1.5 block"><Points score={risk} /></span>
      <span className="block text-[0.9375rem] text-muted">{note}</span>
    </li>
  );
}

// Every step from the readings to the advice, so that it can be checked.
function Trail({ server, usual }) {
  const decision = decide(server, usual);
  const { options, action, kind, title, reason } = decision;
  if (!options.length) return <p><strong>{title}.</strong> {reason}</p>;
  const useful = options.filter(({ drop }) => drop > 0);
  return (
    <ol>
      <Step number={1} title="Is there a problem?">
        <p>The score is <strong>{server.risk} of 100</strong>. A warning begins at {WARNING_SCORE}, and {CRITICAL_SCORE} is critical. {kind === 'wait' ? 'So nothing is wrong.' : 'So yes.'}</p>
      </Step>
      <Step number={2} title="What is the cause?">
        <ul className="space-y-3">
          {server.factors.map(({ key, label, reading, score }) => {
            const unit = RULES[key].unit;
            return (
              <li key={key}>
                <span className="flex justify-between gap-4"><span>{label} <span className="text-muted">{formatValue(reading, unit)}{usual[key] ? `, usually up to ${formatValue(usual[key].high, unit)}` : ''}</span></span><span className="whitespace-nowrap">{count(score, 'point')}</span></span>
                <Points score={score} />
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-muted">{server.factors[0].label} has the most points, and the highest one decides the score.</p>
      </Step>
      <Step number={3} title="What would each choice change?">
        <ul className="-ml-4">
          <Option title="Do nothing" note="The score stays, unless the load changes by itself." risk={server.risk} isChosen={!action} />
          {useful.map(({ key, title: fix, name, from, target, riskAfter }) => (
            <Option key={key} title={fix} note={`If you bring ${name} from ${formatValue(from, RULES[key].unit)} to ${formatValue(target, RULES[key].unit)}.`} risk={riskAfter} isChosen={key === action} />
          ))}
        </ul>
        <p className="mt-3 text-muted">{useful.length < options.length ? 'Changing any other resource alone would not lower the score. ' : ''}The same rules give these scores. The target is what is usual for this server, or ten points below its warning limit if that is lower.</p>
      </Step>
      <Step number={4} title="So what should happen?">
        <p className="wide text-[1.625rem] leading-tight font-bold">{title}</p>
        <p className="mt-2 text-muted">{reason}{action ? ` ${server.recommendation}` : ''}</p>
      </Step>
    </ol>
  );
}

function Before({ server }) {
  const alerts = useAlerts({ server: server.id });
  const list = alerts.data?.pages[0].slice(0, 8);
  if (!list) return <p className="min-h-40 text-muted">{alerts.error?.message}</p>;
  if (!list.length) return <p className="text-muted">This server has not had a problem in the last year.</p>;
  return <AlertList alerts={list} names={new Map([[server.id, server.name]])} />;
}

function Limits({ server }) {
  const isOwn = server.cpuLimit || server.ramLimit || server.diskLimit;
  return (
    <Panel title="The limits it uses" text={isOwn ? `Some of them were set for ${server.name}.` : 'These are the usual ones. Each server can have its own, in its settings.'}>
      <table className="w-full text-right">
        <thead className="text-muted"><tr><th scope="col" className="pb-2 text-left font-normal">Reading</th><th scope="col" className="pb-2 font-normal">Warning</th><th scope="col" className="pb-2 font-normal">Critical</th></tr></thead>
        <tbody>
          {server.factors.toSorted((a, b) => Object.keys(RULES).indexOf(a.key) - Object.keys(RULES).indexOf(b.key)).map(({ key, label, warning, critical }) => (
            <tr key={key} className="border-t border-line last:border-b"><th scope="row" className="py-2 text-left font-normal">{label}</th><td>{formatValue(warning, RULES[key].unit)}</td><td>{formatValue(critical, RULES[key].unit)}</td></tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Content({ servers }) {
  const [server, choose] = useChosen(servers);
  const { usual } = useUsual(server);
  const queue = servers.toSorted(byUrgency).map((one) => ({ server: one, ...decide(one, one.id === server.id ? usual : {}) }));
  const urgent = queue.filter(({ kind }) => kind !== 'wait');
  const [first] = urgent;
  const more = urgent.length > 1 ? ` ${urgent.length - 1} more waiting.` : '';
  return (
    <Page
      tab="Decisions"
      serverId={server.id}
      title={first ? `${first.server.name}: ${first.title.toLowerCase().replace('cpu', 'CPU')}.${more}` : 'Nothing needs doing.'}
      text="Sentinel gives advice and shows how it got there. It never changes anything on your machines."
    >
      <Panel title="What needs attention first">
        <div className="overflow-x-auto" role="region" aria-label="All servers by urgency" tabIndex={0}>
          <table className="w-full min-w-136 text-left">
            <thead className="text-muted"><tr>{['Server', 'Risk', 'When', 'What to do'].map((name) => <th key={name} scope="col" className="pr-8 pb-3 font-normal">{name}</th>)}</tr></thead>
            <tbody>
              {queue.map(({ server: one, kind, title }) => (
                <tr key={one.id} className={`border-y border-line ${one.id === server.id ? 'bg-surface' : ''}`}>
                  <th scope="row" className={`border-l-4 py-2 pr-8 pl-3 font-semibold ${one.id === server.id ? 'border-l-accent' : 'border-l-transparent'}`}><button type="button" aria-pressed={one.id === server.id} onClick={() => choose(one.id)} className="min-h-8 text-left whitespace-nowrap hover:underline">{one.name}</button></th>
                  <td className="py-2 pr-8 font-semibold">{one.risk ?? '–'}</td>
                  <td className="py-2 pr-8"><Sign kind={kind} /></td>
                  <td className="w-1/2 py-2 pr-4">{title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="grid items-start gap-16 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Panel data-tour="decision" title={`How it decided for ${server.name}`} className="max-w-[58rem]"><Trail server={server} usual={usual} /></Panel>
        {server.factors.length ? <Limits server={server} /> : null}
      </div>
      <Panel title="What happened before"><Before server={server} /></Panel>
    </Page>
  );
}

export default function Decisions() {
  return <WithServers page={Content} title="From reading to decision" />;
}
