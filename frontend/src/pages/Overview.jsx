import { useState } from 'react';
import { Link } from 'react-router';
import AlertList from '../components/AlertList.jsx';
import { buttonClass, linkClass } from '../components/Button.jsx';
import { Field } from '../components/Form.jsx';
import Loading, { LoadError } from '../components/Loading.jsx';
import Page from '../components/Page.jsx';
import ServerList from '../components/ServerList.jsx';
import { describeServers } from '../lib/words.js';
import { useActivity, useAlerts, useServers, useUser } from '../queries.js';

const SHOWN_ALERTS = 5;
// Up to this many servers can be taken in at a glance, without searching.
const MANY_SERVERS = 8;

function RecentAlerts({ servers }) {
  const alerts = useAlerts({}).data?.pages[0];
  if (!alerts) return <Loading />;
  return (
    <section className="pt-12">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="text-2xl">Recent alerts</h2>
        {alerts.length > SHOWN_ALERTS ? <Link to="/alerts" className={linkClass}>See all alerts</Link> : null}
      </div>
      {alerts.length ? (
        <AlertList alerts={alerts.slice(0, SHOWN_ALERTS)} names={new Map(servers.map(({ id, name }) => [id, name]))} />
      ) : (
        <p className="border-t border-line pt-3 text-muted">None so far. An alert opens when a server stays above a limit for a minute, or stops reporting.</p>
      )}
    </section>
  );
}

function Servers({ servers }) {
  const [search, setSearch] = useState('');
  const activity = useActivity();
  const found = servers.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <section aria-label="Your servers">
      {servers.length > MANY_SERVERS ? (
        <div className="mb-6 max-w-xs"><Field label="Find a server" type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
      ) : null}
      {found.length ? <ServerList servers={found} activity={activity} /> : <p className="text-muted">No server is called that.</p>}
    </section>
  );
}

export default function Overview() {
  const { data: servers, error, refetch } = useServers();
  const canChange = useUser().data?.role !== 'demo';
  if (!servers) return error ? <LoadError title="Your servers cannot be loaded." error={error} onRetry={refetch} /> : <Loading />;

  const addLink = (look) => (canChange ? <Link to="/servers/new" className={buttonClass(look)}>Add a server</Link> : null);
  if (!servers.length) {
    return <Page title="No servers yet." text="A small program on each machine sends its readings to Sentinel. Setting up the first one takes about two minutes." actions={addLink('primary')} />;
  }
  return (
    <Page {...describeServers(servers)} actions={addLink()}>
      <div className="pt-6">
        <Servers servers={servers} />
        <RecentAlerts servers={servers} />
      </div>
    </Page>
  );
}
