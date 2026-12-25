import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import Button, { buttonClass, linkClass } from '../components/Button.jsx';
import Loading from '../components/Loading.jsx';
import Page, { LoadError } from '../components/Page.jsx';
import { DeleteServer, EditServer, ReplaceKey } from '../components/ServerDialogs.jsx';
import ActiveAlerts from '../dashboard/ActiveAlerts.jsx';
import Comparison from '../dashboard/Comparison.jsx';
import DigitalTwin from '../dashboard/DigitalTwin.jsx';
import Fleet from '../dashboard/Fleet.jsx';
import IncidentReport from '../dashboard/IncidentReport.jsx';
import RiskChecks from '../dashboard/RiskChecks.jsx';
import RiskCore from '../dashboard/RiskCore.jsx';
import RiskRadar from '../dashboard/RiskRadar.jsx';
import ServerPanel from '../dashboard/ServerPanel.jsx';
import Summary from '../dashboard/Summary.jsx';
import { wantsLessMotion } from '../lib/motion.js';
import { downloadReport } from '../lib/report.js';
import { summarize } from '../lib/summary.js';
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
  const panel = useRef(null);
  const shown = useRef(id);

  // The fleet is far below the panel that it changes.
  useEffect(() => {
    if (shown.current === id) return;
    shown.current = id;
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ behavior: wantsLessMotion() ? 'auto' : 'smooth' });
  }, [id]);

  const canChange = user.role !== 'demo';
  const server = servers.find((one) => one.id === (id ?? first)) ?? (id ? null : servers[0]);
  if (!server) {
    return (
      <Page title="This server does not exist" text="It may have been deleted, or it belongs to another account." actions={<Link to="/dashboard" className={buttonClass('primary')}>See your servers</Link>} />
    );
  }

  const { title, text } = describeServers(servers);
  const hasData = server.status !== 'Pending';
  const OpenDialog = DIALOGS[dialog];
  const alerts = servers.flatMap((one) => one.alerts);
  return (
    <Page
      tab={id ? `${server.name}: ${server.status}` : title.replace(/\.$/, '')}
      title="Server health, live"
      text={`${title} ${text}`}
      note={canChange ? null : <>You are viewing the read-only demo. <Link to="/account" className={linkClass}>Create an account</Link> to monitor your own servers.</>}
      actions={
        <>
          {canChange ? <Link to="/servers/new" className={buttonClass('primary')}>Add server</Link> : null}
          {hasData ? <Button look="primary" onClick={() => downloadReport({ server, summary: summarize(servers), alerts, now: Date.now() })}>Download PDF report</Button> : null}
        </>
      }
    >
      <Summary servers={servers} />
      <ServerPanel key={server.id} ref={panel} server={server} hasOthers={servers.length > 1} canChange={canChange} onOpen={setDialog} />
      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[1.4fr_minmax(20rem,0.6fr)]">
        <Fleet servers={servers} selected={server} />
        <ActiveAlerts servers={servers} />
      </div>
      {hasData ? (
        <>
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1.7fr_1.3fr]">
            <RiskChecks server={server} />
            <RiskRadar server={server} servers={servers} />
          </div>
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            <DigitalTwin server={server} />
            <RiskCore server={server} />
          </div>
        </>
      ) : null}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Comparison servers={servers} />
        {hasData ? <IncidentReport key={server.id} server={server} servers={servers} reader={user.name} /> : null}
      </div>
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
