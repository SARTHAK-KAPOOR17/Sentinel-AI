import Page from '../components/Page.jsx';
import Panel, { rowsClass } from '../components/Panel.jsx';
import { formatDuration, formatValue } from '../lib/format.js';
import { RULES } from '../lib/score.js';
import { summarize } from '../lib/summary.js';
import { useNow } from '../lib/useNow.js';
import { byUrgency } from '../lib/words.js';
import { useServers } from '../queries.js';

const SECOND = 1000;

const FAILURES = [
  ['A machine loses its connection', 'Its agent keeps up to an hour of readings, and sends them later. So the charts have no hole.'],
  ['A machine goes silent', 'After a short while it counts as offline. Old values are then marked as old, and it gets no score.'],
  ['Redis stops', 'The backend then reads from the database, and tells its own open pages about changes itself. Everything gets a little slower, and nothing is lost.'],
  ['An update is broken', 'The new version must pass its health check. If it does not, the server returns to the one before by itself.'],
  ['Data is deleted or damaged', 'All data is saved every night. Each copy is restored into a second database right away, to prove that it works.']
];
const CHOICES = [
  ['Why rules and not a trained model?', 'A rule can be checked by anyone, and it is right from the first day. A forecast of the next 15 minutes is being tested on real readings. It will be added only if it beats the guess that nothing changes.'],
  ['Why does the highest resource decide the score?', 'A server with a full disk is in trouble, however idle its processor is. An average would hide that.'],
  ['Why an average of one minute for the CPU?', 'It jumps around all the time. One busy second is no reason to wake anybody.'],
  ['Why PostgreSQL for the readings?', 'Accounts, servers, alerts and readings belong together, and one database keeps them consistent. At one reading every ten seconds per server, it has plenty of room.'],
  ['Why one socket for live updates?', 'The backend sends only the server that has changed, as soon as it changes. Asking again and again would cost more and show less.']
];

function useFacts() {
  const servers = useServers().data ?? [];
  const now = useNow();
  const newest = Math.max(...servers.map(({ lastSeen }) => (lastSeen ? new Date(lastSeen).getTime() : 0)), 0);
  const latencies = servers.map(({ status, latency }) => (status === 'Offline' ? null : latency)).filter(Number.isFinite);
  const { healthy, warning, critical } = summarize(servers);
  const age = Math.max(0, now - newest);
  return {
    reporting: healthy + warning + critical,
    latency: latencies.length ? formatValue(Math.min(...latencies), 'milliseconds') : '–',
    age: !newest ? '–' : age < 60 * SECOND ? `${Math.round(age / SECOND)} s` : formatDuration(age),
    servers,
    judged: servers.reduce((sum, { factors }) => sum + factors.length, 0)
  };
}

const REAL = [
  ['Real', 'every reading on the live page, its score, the alerts, the history, every replay, and the times above.'],
  ['Simulated', 'what you break on the live page or in the Lab, and the failure on the start page. Each one says so.'],
  ['Assumed', 'what a fix would do. Sentinel takes the usual level of that reading, and scores it by the same rules.'],
  ['Not there yet', 'a forecast. One is being tested on real readings.']
];

export default function How() {
  const { reporting, latency, age, judged, servers } = useFacts();
  const [example] = servers.toSorted(byUrgency).filter(({ factors }) => factors.length);
  const [top] = example?.factors ?? [];
  const alerts = servers.flatMap((server) => server.alerts).length;
  const steps = [
    { title: 'Measure', by: 'Python', value: reporting, unit: reporting === 1 ? 'server reporting' : 'servers reporting', text: 'A small program on each machine reads CPU, memory, disk, temperature and network every ten seconds.', facts: example?.factors.toSorted((a, b) => Object.keys(RULES).indexOf(a.key) - Object.keys(RULES).indexOf(b.key)).map(({ key, label, reading }) => [label, formatValue(reading, RULES[key].unit)]) },
    { title: 'Receive', by: 'Node.js, PostgreSQL', value: latency, unit: 'fastest way to Sentinel', text: 'The backend checks the key and every value, and stores the reading in the database.', facts: example && [['From', example.hostname ?? example.name], ['Latency', formatValue(example.latency, 'milliseconds')]] },
    { title: 'Judge', by: 'Node.js', value: judged, unit: 'readings judged right now', text: 'Fixed rules turn each reading into points. A limit that is crossed for a minute opens an alert and sends an email.', facts: example && [['Risk', `${example.risk} of 100`], ['State', example.status], ['Decided by', top.label]] },
    { title: 'Show', by: 'Redis, Socket.IO, React', value: age, unit: 'since the newest reading', text: 'Redis passes the change on, and a WebSocket brings it to every open page.', facts: [['Servers', servers.length], ['Open alerts', alerts]] }
  ];
  return (
    <Page tab="How it works" title="From a machine to this page." text={`The numbers are from this moment.${example ? ` The values shown are those of ${example.name}.` : ''}`}>
      <ol data-tour="pipeline" className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(({ title, by, value, unit, text, facts }) => (
          <li key={title}>
            <span className="relative mb-5 block h-3.5" aria-hidden="true">
              <span className="absolute top-1/2 right-0 left-5 h-0.5 -translate-y-1/2 overflow-hidden bg-accent xl:-right-4"><span className="absolute inset-0 animate-travel"><span className="block h-full w-1/3 bg-heat" /></span></span>
              <span className="absolute left-0 size-3.5 rounded-full bg-accent" />
            </span>
            <h2 className="widish text-[1.625rem] leading-tight font-bold">{title}</h2>
            <p className="text-muted">{by}</p>
            <p className="mt-2 text-[2rem] leading-tight font-bold">{value}</p>
            <p className="text-muted">{unit}</p>
            <p className="mt-3">{text}</p>
            {facts ? <dl className="mt-4">{facts.map(([name, fact]) => <div key={name} className="flex justify-between gap-4 border-b border-line py-1.5 text-[0.9375rem]"><dt className="text-muted">{name}</dt><dd className="text-right wrap-anywhere">{fact}</dd></div>)}</dl> : null}
          </li>
        ))}
      </ol>
      <Panel title="What happens if something fails">
        <dl className={rowsClass}>{FAILURES.map(([name, text]) => <div key={name} className="grid gap-x-8 gap-y-1 py-4 md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]"><dt className="font-semibold">{name}</dt><dd>{text}</dd></div>)}</dl>
      </Panel>
      <Panel title="Why it was built this way" className="max-w-[52rem]">
        <div className={rowsClass}>
          {CHOICES.map(([question, answer]) => (
            <details key={question}>
              <summary className="py-3 font-semibold hover:text-accent">{question}</summary>
              <p className="pb-4 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </Panel>
      <Panel title="What is real and what is not" className="max-w-[52rem]">
        <ul className="list-disc space-y-2 pl-5">{REAL.map(([name, text]) => <li key={name}><strong>{name}:</strong> {text}</li>)}</ul>
      </Panel>
    </Page>
  );
}
