import { Radio, RefreshCw } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { linkClass } from './components/Button.jsx';
import Footer from './components/Footer.jsx';
import Header, { ThemeButton } from './components/Header.jsx';
import Loading from './components/Loading.jsx';
import Main from './components/Main.jsx';
import { describeServers } from './lib/words.js';
import { useLiveUpdates } from './live.js';
import { LiveContext, signOut, useServers } from './queries.js';

const navClass = 'flex h-full items-center gap-2 border-y-2 border-transparent px-2 hover:text-accent aria-[current=page]:border-b-accent aria-[current=page]:font-semibold sm:px-3';

function Avatar({ user }) {
  const [hasFailed, setFailed] = useState(false);
  if (user.picture && !hasFailed) {
    return <img src={user.picture} alt="" width="36" height="36" className="size-9 rounded-full" onError={() => setFailed(true)} />;
  }
  return (
    <span className="grid size-9 place-items-center rounded-full bg-accent text-lg font-semibold text-on-accent" aria-hidden="true">
      {user.name.trim()[0]?.toUpperCase()}
    </span>
  );
}

// Tells, on every page, how the servers are doing: in the icon of the browser tab,
// and to screen readers as soon as it changes.
function Announcer({ servers }) {
  const { tone, title } = servers?.length ? describeServers(servers) : {};
  useEffect(() => {
    document.querySelector('link[rel="icon"]').href = tone === 'bad' ? '/icon-alert.svg' : '/icon.svg';
  }, [tone]);
  return <p role="status" className="sr-only">{title}</p>;
}

function UserHeader({ user, isLive }) {
  const { data: servers } = useServers();
  const open = servers?.flatMap((server) => server.alerts) ?? [];
  const badge = open.some(({ severity }) => severity === 'critical') ? 'bg-bad-band text-on-bad' : 'bg-warn-band text-on-warn';
  const LiveIcon = isLive ? Radio : RefreshCw;
  return (
    <Header home="/dashboard" isCompact>
      <Announcer servers={servers} />
      <nav aria-label="Main" className="flex h-full flex-1 gap-1">
        <NavLink to="/dashboard" className={navClass}>Overview</NavLink>
        <NavLink to="/alerts" className={navClass}>
          Alerts
          {open.length ? <span className={`rounded-full px-2 text-sm font-semibold ${badge}`}>{open.length}<span className="sr-only"> open</span></span> : null}
        </NavLink>
      </nav>
      <p className={`flex items-center gap-1.5 text-muted ${isLive ? 'max-sm:hidden' : ''}`}>
        <LiveIcon className="size-4" aria-hidden="true" />
        {isLive ? 'Live' : 'Reconnecting'}
      </p>
      <div className="flex items-center gap-1">
        <ThemeButton />
        {user.role === 'demo' ? null : (
          <Link to="/account" className="grid size-11 place-items-center rounded-full hover:bg-wash" aria-label="Your account"><Avatar user={user} /></Link>
        )}
      </div>
    </Header>
  );
}

function DemoNotice() {
  return (
    <aside aria-label="About the demo" className="border-b border-line bg-wash print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <p className="flex-1 basis-72 py-2">This is the demo: real servers, but you cannot change anything.</p>
        <Link to="/account" className={`inline-flex min-h-11 items-center ${linkClass}`}>Create your own account</Link>
        <button type="button" onClick={signOut} className={`min-h-11 ${linkClass}`}>Leave the demo</button>
      </div>
    </aside>
  );
}

export default function SignedIn({ user }) {
  const isLive = useLiveUpdates();
  return (
    <LiveContext value={isLive}>
      <UserHeader user={user} isLive={isLive} />
      {user.role === 'demo' ? <DemoNotice /> : null}
      <Main>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Main>
      <Footer />
    </LiveContext>
  );
}
