import { useState } from 'react';
import Chart from '../components/Chart.jsx';
import Curve from '../components/Curve.jsx';
import Explain from '../components/Explain.jsx';
import Page from '../components/Page.jsx';
import Panel, { boxClass, rowsClass } from '../components/Panel.jsx';
import Pill from '../components/Pill.jsx';
import ServerChoice from '../components/ServerChoice.jsx';
import WithServers from '../components/WithServers.jsx';
import { formatValue } from '../lib/format.js';
import { CHARTS } from '../lib/measures.js';
import { RULES } from '../lib/score.js';
import useChosen from '../lib/useChosen.js';
import { isUnusual } from '../lib/usual.js';
import useUsual from '../lib/useUsual.js';

const ABOUT = {
  cpu: { means: 'How busy the processor cores are. The average of the last minute counts, because it jumps around all the time.', harm: 'Near the limit, every request waits in line.', look: 'The process at the top of the task manager, or of "top" on Linux.' },
  ram: { means: 'How much of the working memory is in use.', harm: 'When it runs out, the system stops programs to save itself.', look: 'A process that only ever grows. That is a memory leak.' },
  disk: { means: 'How full the main drive is.', harm: 'A full disk stops databases, logs and updates at once.', look: 'Old logs, backups and container images.' },
  temperature: { means: 'The warmest sensor of the processor. Many cloud servers do not report one.', harm: 'Too warm, and the processor slows itself down.', look: 'Dust, a stopped fan, or a blocked air outlet.' }
};
const SERIES = CHARTS.flatMap(({ title, unit, series }) => series.map((one) => ({ title, unit, one })));

const roomOf = ({ reading, warning, critical }, unit) => {
  if (reading < warning) return `${formatValue(warning - reading, unit)} until a warning`;
  return reading < critical ? `${formatValue(critical - reading, unit)} until it is critical` : 'Above the critical limit';
};

function Detail({ server, factor, usual, week }) {
  const [hover, setHover] = useState(null);
  const unit = RULES[factor.key].unit;
  const { means, harm, look } = ABOUT[factor.key];
  const { one } = SERIES.find(({ one: { name } }) => name === factor.key);
  const facts = [
    ['Now', formatValue(factor.reading, unit)],
    [`Usual for ${server.name}`, usual ? `${formatValue(usual.low, unit)} to ${formatValue(usual.high, unit)}` : 'Not known yet'],
    ['Warning from', formatValue(factor.warning, unit)],
    ['Critical from', formatValue(factor.critical, unit)],
    ['Points now', `${factor.score} of 100`]
  ];
  const name = factor.label === 'CPU' ? 'CPU' : factor.label.toLowerCase();
  return (
    <>
      <div className="grid items-start gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel kind={`On ${server.name}`} title={factor.label}>
          <p className="text-muted">{means} {harm}</p>
          <p className="mt-2 text-muted"><strong className="text-ink">Look first at:</strong> {look}</p>
          <dl className={`mt-5 ${rowsClass}`}>
            {facts.map(([label, value]) => (
              <div key={label} className="grid grid-cols-2 gap-4 py-2"><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>
            ))}
          </dl>
        </Panel>
        <Panel title={`Risk of ${server.name} as ${name} changes`}>
          <Curve limits={factor} reading={factor.reading} usual={usual} height="h-72" hasLabels unit={unit === 'degrees' ? '°' : '%'} />
          <Explain title="How is this worked out?">
            <p>The line is the rule behind the score: it shows how many points each value gives. Ordinary use gives few. From the warning limit on, every percent counts.</p>
            <p>The band is where this server was in four of five hours of the last week. A reading more than 10 points outside of it is called unusual. That is only a hint, and does not change the score.</p>
          </Explain>
        </Panel>
      </div>
      <Panel title={`${factor.label}, the last 7 days`}>
        <div className="min-h-72">{week ? <Chart title={`${factor.label} of the week`} unit={unit} series={[one]} history={week} hover={hover} onHover={setHover} /> : null}</div>
      </Panel>
    </>
  );
}

function Content({ servers }) {
  const [server, choose] = useChosen(servers);
  const [key, setKey] = useState(null);
  const { week, usual } = useUsual(server);
  const readings = server.factors.toSorted((a, b) => Object.keys(RULES).indexOf(a.key) - Object.keys(RULES).indexOf(b.key));
  const factor = readings.find((one) => one.key === key) ?? server.factors[0];
  const unusual = readings.filter((one) => isUnusual(one.reading, usual[one.key])).map(({ label }) => label);
  const title = !factor ? `${server.name} is not reporting.` : unusual.length ? `${unusual.join(' and ')} ${unusual.length === 1 ? 'is' : 'are'} unusual for ${server.name}.` : `Everything is as usual on ${server.name}.`;
  return (
    <Page
      tab="Parameters"
      serverId={server.id}
      title={title}
      text="Each chart shows how many points a value gives. The dot is where the reading is now, and the shaded strip is what is usual for this server."
    >
      <ServerChoice servers={servers} chosen={server} onChoose={choose} />
      {factor ? (
        <>
          <ul data-tour="readings" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {readings.map((one) => {
              const unit = RULES[one.key].unit;
              return (
                <li key={one.key}>
                  <button type="button" aria-pressed={one.key === factor.key} onClick={() => setKey(one.key)} className="block size-full rounded-[10px] border-b-4 border-transparent bg-surface px-4 pt-3.5 pb-2.5 text-left transition-colors hover:bg-wash aria-pressed:border-accent aria-pressed:bg-wash">
                    <span className="flex items-baseline justify-between gap-3"><span>{one.label}</span>{isUnusual(one.reading, usual[one.key]) ? <span className="text-[0.9375rem] font-semibold text-warn"><span className="text-xs" aria-hidden="true">▲</span> unusual</span> : null}</span>
                    <strong className="block text-2xl leading-snug">{formatValue(one.reading, unit)}</strong>
                    <span className="mt-3 block"><Curve limits={one} reading={one.reading} usual={usual[one.key]} /></span>
                    <span className="mt-2 block text-[0.9375rem] text-muted">{roomOf(one, unit)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Detail server={server} factor={factor} usual={usual[factor.key]} week={week} />
        </>
      ) : <div className={`flex flex-wrap items-center gap-4 p-5 ${boxClass}`}><Pill state={server.status} /><p>{server.cause}. {server.recommendation}</p></div>}
    </Page>
  );
}

export default function Parameters() {
  return <WithServers page={Content} title="Every reading, explained" />;
}
