import { useSearchParams } from 'react-router';
import AlertList from '../components/AlertList.jsx';
import Button from '../components/Button.jsx';
import { Choice } from '../components/Form.jsx';
import Loading, { LoadError } from '../components/Loading.jsx';
import Page from '../components/Page.jsx';
import Segments from '../components/Segments.jsx';
import { count } from '../lib/format.js';
import { useAlerts, useServers } from '../queries.js';

const STATES = { all: 'All', open: 'Open', closed: 'Resolved' };
const EVERY_SERVER = 'All servers';

export default function Alerts() {
  const [params, setParams] = useSearchParams();
  const state = params.get('state') ?? 'all';
  const server = params.get('server');
  const alerts = useAlerts({ state: state === 'all' ? undefined : state, server: server ?? undefined });
  const all = useServers();
  const failed = [all, alerts].find(({ data, error }) => error && !data);
  if (failed) return <LoadError title="The alerts cannot be loaded." error={failed.error} onRetry={failed.refetch} />;
  if (!all.data) return <Loading />;

  const servers = all.data;
  const list = alerts.data?.pages.flat();
  const open = servers.flatMap((item) => item.alerts);
  const tone = open.some(({ severity }) => severity === 'critical') ? 'bad' : open.length ? 'warn' : 'quiet';

  const change = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const nameOf = (id) => servers.find((item) => item.id === id)?.name;
  const chooseServer = ({ target }) => change('server', servers.find(({ name }) => name === target.value)?.id);

  return (
    <Page
      tab="Alerts"
      tone={tone}
      title={open.length ? `${count(open.length, 'alert')} open.` : 'No open alerts.'}
      text={
        open.length
          ? open.slice(0, 3).map(({ serverId, message }) => `${nameOf(serverId)}: ${message}.`).join(' ')
          : 'An alert opens when a server stays above a limit for a minute, or stops reporting. It closes by itself when that is over.'
      }
    >
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4 py-6">
        <Segments label="State" options={STATES} value={state} onChange={(value) => change('state', value === 'all' ? null : value)} />
        {servers.length > 1 ? (
          <div className="w-56"><Choice label="Server" options={[EVERY_SERVER, ...servers.map(({ name }) => name)]} value={nameOf(server) ?? EVERY_SERVER} onChange={chooseServer} /></div>
        ) : null}
      </div>
      {!list ? <Loading /> : null}
      {list?.length ? <AlertList alerts={list} names={new Map(servers.map(({ id, name }) => [id, name]))} /> : null}
      {list && !list.length ? <p className="border-t border-line pt-4 text-muted">There are no alerts like this from the last year.</p> : null}
      {alerts.hasNextPage ? <Button className="mt-6" onClick={() => alerts.fetchNextPage()} isBusy={alerts.isFetchingNextPage}>Show older ones</Button> : null}
    </Page>
  );
}
