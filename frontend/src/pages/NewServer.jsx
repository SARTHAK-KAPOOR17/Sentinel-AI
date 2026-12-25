import { Link, Navigate } from 'react-router';
import * as api from '../api.js';
import AgentSetup from '../components/AgentSetup.jsx';
import Button, { buttonClass } from '../components/Button.jsx';
import { FormError, onSubmit } from '../components/Form.jsx';
import Page from '../components/Page.jsx';
import Panel from '../components/Panel.jsx';
import ServerFields, { readServerFields } from '../components/ServerFields.jsx';
import { reloadServers, useAction, useServers, useSignedInUser } from '../queries.js';

function Connect({ added }) {
  const server = useServers().data?.find(({ id }) => id === added.id);
  const isConnected = server && server.status !== 'Pending';
  return (
    <Page
      title={isConnected ? `${added.name} is connected` : `Connect ${added.name}`}
      text={isConnected ? 'Its first reading has arrived.' : 'This page notices by itself when the first reading arrives.'}
      actions={isConnected ? <Link to={`/servers/${added.id}`} className={buttonClass('primary')}>See its readings</Link> : null}
    >
      <Panel eyebrow="Setup" title="Start the agent on the machine" className="animate-rise"><div className="max-w-4xl"><AgentSetup apiKey={added.apiKey} /></div></Panel>
    </Page>
  );
}

export default function NewServer() {
  const isDemo = useSignedInUser().role === 'demo';
  const add = useAction((values) => api.addServer(readServerFields(values)), reloadServers);
  if (isDemo) return <Navigate to="/account" replace />;
  if (add.data) return <Connect added={add.data} />;
  return (
    <Page title="Add a server" text="Any machine with Windows, Linux or macOS. Give it a name first, then you get the commands that connect it.">
      <Panel title="New server" className="max-w-2xl animate-rise">
        <form onSubmit={onSubmit(add.mutate)} className="space-y-5">
          <ServerFields />
          <FormError error={add.error} />
          <Button type="submit" look="primary" isBusy={add.isPending}>Add the server</Button>
        </form>
      </Panel>
    </Page>
  );
}
