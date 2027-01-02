import { useState } from 'react';
import { Link, useParams } from 'react-router';
import Button, { buttonClass, linkClass } from '../components/Button.jsx';
import Explain from '../components/Explain.jsx';
import Loading from '../components/Loading.jsx';
import Page, { LoadError } from '../components/Page.jsx';
import { DeleteServer, EditServer, ReplaceKey } from '../components/ServerDialogs.jsx';
import ActiveAlerts from '../dashboard/ActiveAlerts.jsx';
import Cockpit from '../dashboard/Cockpit.jsx';
import Comparison, { LastDay } from '../dashboard/Comparison.jsx';
import IncidentReport from '../dashboard/IncidentReport.jsx';
import LastHour from '../dashboard/LastHour.jsx';
import RiskChecks from '../dashboard/RiskChecks.jsx';
import ServerPanel from '../dashboard/ServerPanel.jsx';
import { downloadReport } from '../lib/report.js';
import { summarize } from '../lib/summary.js';
import useFault from '../lib/useFault.js';
import { byUrgency, describeServers } from '../lib/words.js';
import { useServers, useSignedInUser } from '../queries.js';

const DIALOGS = { edit: EditServer, key: ReplaceKey, delete: DeleteServer };

function NoServers({ canChange }) {
  return (
    <Page
      title="No servers yet"
      text="A small program on each machine sends its readings to Sentinel. Setting up the first one takes about two minutes."
      actions={canChange ? <Link to="/servers/new" className={buttonClass('primary')}>Add server</Link> : null}
    />
  );
}

function Panels({ servers, user }) {
  const { id } = useParams();
  const [dialog, setDialog] = useState(null);
  // The most urgent server is shown first. It stays, even if another one gets more
  // urgent, so that the page does not change under the reader's eyes.
  const [first] = useState(() => servers.toSorted(byUrgency)[0].id);
  const canChange = user.role !== 'demo';
  const server = servers.find((one) => one.id === (id ?? first)) ?? (id ? null : servers[0]);
  const play = useFault(server);
  if (!server) {
    return (
      <Page title="This server does not exist" text="It may have been deleted, or it belongs to another account." actions={<Link to="/dashboard" className={buttonClass('primary')}>See your servers</Link>} />
    );
  }

  const { title, text } = describeServers(play.fault ? [play.shown] : servers);
  const hasData = server.status !== 'Pending';
  const OpenDialog = DIALOGS[dialog];
  const alerts = servers.flatMap((one) => one.alerts);
  const report = () => downloadReport({ server, summary: summarize(servers), alerts, now: Date.now() });
  return (
    <Page
      tab={id ? `${server.name}: ${server.status}` : describeServers(servers).title.replace(/\.$/, '')}
      serverId={server.id}
      stage={
        <Cockpit
          servers={servers}
          selected={server}
          play={play}
          title={title}
          text={play.fault ? 'Simulation: this happens only in your browser. The real server is not touched.' : text}
          note={canChange ? null : <>You are viewing the read-only demo. <Link to="/account" className={linkClass}>Create an account</Link> to monitor your own servers.</>}
          actions={canChange ? <Link to="/servers/new" className={buttonClass('primary')}>Add server</Link> : null}
        />
      }
    >
      <Explain title="How do I read the hall?">
        <p>Each rack is one of your servers, and each row of lamps is one of its readings. The amber and the red mark on a row are its warning and its critical limit. The chosen server stands in front, and a click on another rack chooses that one.</p>
        <p>Colour means risk, as on a thermal camera: violet is calm, red is a warning, and orange to almost white is critical. Then the rack trembles and the floor makes waves. The fans on top turn with the CPU, and the lights that run over the floor are network traffic.</p>
      </Explain>
      <LastHour servers={servers} selected={server} />
      {hasData ? <RiskChecks server={server} /> : null}
      <ServerPanel key={server.id} server={server} canChange={canChange} onOpen={setDialog} />
      <ActiveAlerts servers={servers} aside={hasData ? <Button onClick={report}>Download report for {server.name}</Button> : null} />
      <div className="grid items-start gap-16 lg:grid-cols-2">
        <LastDay servers={servers} />
        <Comparison servers={servers} />
      </div>
      {hasData ? <IncidentReport key={`report-${server.id}`} server={server} servers={servers} reader={user.name} /> : null}
      {OpenDialog ? <OpenDialog server={server} onClose={() => setDialog(null)} /> : null}
    </Page>
  );
}

export default function Dashboard() {
  const { data: servers, error, refetch } = useServers();
  const user = useSignedInUser();
  if (!servers) return error ? <LoadError title="Your servers cannot be loaded" error={error} onRetry={refetch} /> : <Loading />;
  if (!servers.length) return <NoServers canChange={user.role !== 'demo'} />;
  return <Panels servers={servers} user={user} />;
}
