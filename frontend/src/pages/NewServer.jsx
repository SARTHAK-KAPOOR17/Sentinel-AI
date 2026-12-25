import { Link, Navigate } from 'react-router';
import * as api from '../api.js';
import AgentSetup from '../components/AgentSetup.jsx';
import Button, { buttonClass } from '../components/Button.jsx';
import { FormError, onSubmit } from '../components/Form.jsx';
import FormPage from '../components/FormPage.jsx';
import Page from '../components/Page.jsx';
import ServerFields, { readServerFields } from '../components/ServerFields.jsx';
import { reloadServers, useAction, useServers, useUser } from '../queries.js';

function Connect({ added }) {
  const server = useServers().data?.find(({ id }) => id === added.id);
  const isConnected = server && server.status !== 'Pending';
  return (
    <Page
      title={isConnected ? `${added.name} is connected.` : `Connect ${added.name}`}
      text={isConnected ? 'Its first reading has arrived.' : 'This page notices by itself when the first reading arrives.'}
      actions={<Link to={isConnected ? `/servers/${added.id}` : '/dashboard'} className={buttonClass(isConnected ? 'primary' : 'secondary')}>{isConnected ? 'See its readings' : 'Do this later'}</Link>}
    >
      <div className="max-w-3xl"><AgentSetup apiKey={added.apiKey} /></div>
    </Page>
  );
}

export default function NewServer() {
  const isDemo = useUser().data?.role === 'demo';
  const add = useAction((values) => api.addServer(readServerFields(values)), reloadServers);
  if (isDemo) return <Navigate to="/account" replace />;
  if (add.data) return <Connect added={add.data} />;
  return (
    <FormPage title="Add a server" text="Any machine with Windows, Linux or macOS. Give it a name first, then you get the commands that connect it.">
      <form onSubmit={onSubmit(add.mutate)} className="space-y-5">
        <ServerFields />
        <FormError error={add.error} />
        <Button type="submit" look="primary" isBusy={add.isPending}>Add the server</Button>
      </form>
    </FormPage>
  );
}
