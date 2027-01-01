import { Link } from 'react-router';
import { useServers, useSignedInUser } from '../queries.js';
import { buttonClass } from './Button.jsx';
import Loading from './Loading.jsx';
import Page, { LoadError } from './Page.jsx';

// For pages that show servers: they begin only when there are some.
export default function WithServers({ page: Content, title }) {
  const { data: servers, error, refetch } = useServers();
  const canChange = useSignedInUser().role !== 'demo';
  if (!servers) return error ? <LoadError title="Your servers cannot be loaded" error={error} onRetry={refetch} /> : <Loading />;
  if (servers.length) return <Content servers={servers} />;
  return <Page title={title} text="Connect a server first. Then this page fills by itself." actions={canChange ? <Link to="/servers/new" className={buttonClass('primary')}>Add server</Link> : null} />;
}
