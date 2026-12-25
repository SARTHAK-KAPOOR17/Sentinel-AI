import { useState } from 'react';
import { Link, useParams } from 'react-router';
import AlertList from '../components/AlertList.jsx';
import Button, { linkClass } from '../components/Button.jsx';
import History from '../components/History.jsx';
import Loading, { LoadError } from '../components/Loading.jsx';
import Meter from '../components/Meter.jsx';
import Page from '../components/Page.jsx';
import { DeleteServer, EditServer, ReplaceKey } from '../components/ServerDialogs.jsx';
import { formatDate, formatDuration, formatMoment, formatRecent, formatValue } from '../lib/format.js';
import { useNow } from '../lib/useNow.js';
import { toneOf } from '../lib/words.js';
import { useAlerts, useServers, useUser } from '../queries.js';
import NotFound from './NotFound.jsx';

const HOUR = 3_600_000;
const SHOWN_ALERTS = 5;
const DIALOGS = { edit: EditServer, key: ReplaceKey, delete: DeleteServer };

function describeServer(server, now) {
  const { status, lastSeen, offlineAlerts } = server;
  if (status === 'Pending') return 'Waiting for the first reading. It arrives a few seconds after the agent has started on the machine.';
  if (status === 'Healthy') return 'Fine. All resources are below their limits.';
  if (status !== 'Offline') return `${server.cause}. ${server.recommendation}`;
  const since = `Offline since ${formatRecent(lastSeen, now)}.`;
  return offlineAlerts ? `${since} Check that the machine is on, and that the agent is running and can reach Sentinel.` : `${since} You get no alerts about that, because offline alerts are off for this server.`;
}

function CurrentValues({ server, now }) {
  const factorOf = (name) => server.factors.find(({ key }) => key === name);
  const isOffline = server.status === 'Offline';
  return (
    <section aria-label={isOffline ? 'Last values' : 'Present values'} className="py-8">
      {isOffline ? <p className="mb-5 text-muted">The last values, from {formatRecent(server.lastSeen, now)}:</p> : null}
      <dl className="grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">
        <Meter label="CPU" value={server.cpu} unit="percent" factor={factorOf('cpu')} />
        <Meter label="Memory" value={server.ram} unit="percent" factor={factorOf('ram')} />
        <Meter label="Disk" value={server.disk} unit="percent" factor={factorOf('disk')} />
        <Meter label="Temperature" value={server.temperature} unit="degrees" factor={factorOf('temperature')} />
        {server.temperature === null ? <Meter label="Network" value={server.network} unit="speed" /> : null}
      </dl>
    </section>
  );
}

function ServerAlerts({ server }) {
  const alerts = useAlerts({ server: server.id }).data?.pages[0];
  if (!alerts) return null;
  return (
    <section aria-labelledby="alerts" className="border-t border-line pt-8 pb-10">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 id="alerts" className="text-2xl">Alerts</h2>
        {alerts.length > SHOWN_ALERTS ? <Link to={`/alerts?server=${server.id}`} className={linkClass}>See all of this server</Link> : null}
      </div>
      {alerts.length ? <AlertList alerts={alerts.slice(0, SHOWN_ALERTS)} /> : <p className="text-muted">None in the last year.</p>}
    </section>
  );
}

function RiskScore({ server }) {
  if (!server.factors.length) return null;
  return (
    <section aria-labelledby="risk" className="border-t border-line pt-8 pb-10">
      <h2 id="risk" className="text-2xl">Risk score: {server.risk} of 100</h2>
      <p className="mt-2 mb-4 max-w-3xl text-muted">
        Each resource gets points for the average of its last minute: 60 at its warning limit, 85 at its critical one. The server gets the score of the resource that is closest to trouble. These are fixed rules, not a trained model.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full max-w-3xl text-right tabular-nums">
          <thead>
            <tr>{['Resource', 'Last minute', 'Warning from', 'Critical from', 'Points'].map((title) => <th key={title} scope="col" className="py-2 pl-3 align-bottom font-semibold first:pl-0 first:text-left sm:pl-6">{title}</th>)}</tr>
          </thead>
          <tbody>
            {server.factors.map(({ key, label, reading, warning, critical, score }) => {
              const unit = key === 'temperature' ? 'degrees' : 'percent';
              return (
                <tr key={key} className="border-t border-line">
                  <th scope="row" className="py-2 text-left font-normal">{label}</th>
                  <td className="py-2 pl-3 sm:pl-6">{formatValue(reading, unit)}</td>
                  <td className="py-2 pl-3 sm:pl-6">{formatValue(warning, unit)}</td>
                  <td className="py-2 pl-3 sm:pl-6">{formatValue(critical, unit)}</td>
                  <td className="py-2 pl-3 font-semibold sm:pl-6">{score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function About({ server, now, canChange, onOpen }) {
  const facts = {
    Role: server.role,
    Environment: server.environment,
    'Name on the network': server.hostname,
    System: server.os,
    'Running for': Number.isFinite(server.uptimeHours) && server.status !== 'Offline' ? formatDuration(server.uptimeHours * HOUR) : null,
    Programs: server.processes,
    'Last reading': server.lastSeen && formatRecent(server.lastSeen, now),
    Added: formatDate(server.createdAt)
  };
  return (
    <section aria-labelledby="about" className="border-t border-line pt-8">
      <h2 id="about" className="mb-4 text-2xl">About this server</h2>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(facts).filter(([, value]) => value != null).map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {canChange ? (
        <div className="mt-8 flex flex-wrap gap-3 print:hidden">
          <Button onClick={() => onOpen('key')}>Get a new key</Button>
          <Button look="danger" onClick={() => onOpen('delete')}>Delete this server</Button>
        </div>
      ) : null}
    </section>
  );
}

export default function Server() {
  const { id } = useParams();
  const now = useNow();
  const [dialog, setDialog] = useState(null);
  const { data: servers, error, refetch } = useServers();
  const canChange = useUser().data?.role !== 'demo';
  if (!servers) return error ? <LoadError title="This server cannot be loaded." error={error} onRetry={refetch} /> : <Loading />;

  const server = servers.find((item) => item.id === id);
  if (!server) return <NotFound title="This server does not exist." text="It may have been deleted, or it belongs to another account." />;

  const isPending = server.status === 'Pending';
  const OpenDialog = DIALOGS[dialog];
  return (
    <Page
      tab={`${server.name}: ${server.status}`}
      tone={toneOf(server)}
      title={server.name}
      text={describeServer(server, now)}
      actions={
        <>
          {canChange && isPending ? <Button look="primary" onClick={() => setDialog('key')}>Show the setup commands</Button> : null}
          {canChange ? <Button onClick={() => setDialog('edit')}>Change</Button> : null}
          {isPending ? null : <Button onClick={() => window.print()}>Save as PDF</Button>}
        </>
      }
    >
      <p className="mt-4 hidden text-muted print:block">From Sentinel AI, {formatMoment(now)}</p>
      {isPending ? null : (
        <>
          <CurrentValues server={server} now={now} />
          <History server={server} />
          <ServerAlerts server={server} />
          <RiskScore server={server} />
        </>
      )}
      <About server={server} now={now} canChange={canChange} onOpen={setDialog} />
      {OpenDialog ? <OpenDialog server={server} onClose={() => setDialog(null)} /> : null}
    </Page>
  );
}
