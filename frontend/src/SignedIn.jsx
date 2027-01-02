import { Suspense, useEffect } from 'react';
import { Outlet } from 'react-router';
import Loading from './components/Loading.jsx';
import Main from './components/Main.jsx';
import Tour from './components/Tour.jsx';
import { describeServers } from './lib/words.js';
import { useLiveUpdates } from './live.js';
import { LiveContext, useServers } from './queries.js';

// Tells, on every page, how the servers are doing: in the icon of the browser tab,
// and to screen readers as soon as it changes.
function Announcer() {
  const { data: servers } = useServers();
  const { tone, title } = servers?.length ? describeServers(servers) : {};
  useEffect(() => {
    document.querySelector('link[rel="icon"]').href = tone === 'bad' ? '/icon-alert.svg' : '/icon.svg';
  }, [tone]);
  return <p role="status" className="sr-only">{title}</p>;
}

export default function SignedIn() {
  const isLive = useLiveUpdates();
  return (
    <LiveContext value={isLive}>
      <Announcer />
      <Main>
        <Tour>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </Tour>
      </Main>
    </LiveContext>
  );
}
