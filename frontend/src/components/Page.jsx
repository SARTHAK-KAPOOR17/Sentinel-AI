import { use, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { SOURCE_URL } from '../api.js';
import { useTheme } from '../lib/theme.js';
import useTitle from '../lib/useTitle.js';
import { LiveContext, signOut, useServers, useSignedInUser } from '../queries.js';
import Button from './Button.jsx';
import { useTour } from './Tour.jsx';

function LiveSign() {
  const isLive = use(LiveContext);
  return (
    <p role="status" className="flex items-center gap-1.5 whitespace-nowrap">
      <span className={`text-xs ${isLive ? 'text-good' : 'text-warn'}`} aria-hidden="true">{isLive ? '●' : '▲'}</span>
      <span className={isLive ? 'xl:max-[90rem]:sr-only' : ''}>{isLive ? 'Live' : 'Disconnected'}</span>
    </p>
  );
}

function Avatar({ user }) {
  const [hasFailed, setFailed] = useState(false);
  if (user.picture && !hasFailed) {
    return <img src={user.picture} alt="" width="24" height="24" className="size-6 rounded-full" onError={() => setFailed(true)} />;
  }
  return <span className="grid size-6 place-items-center rounded-full bg-wash text-sm" aria-hidden="true">{user.name.trim()[0]?.toUpperCase()}</span>;
}

const PAGES = [['/replay', 'Replay'], ['/decisions', 'Decisions'], ['/parameters', 'Parameters'], ['/lab', 'Lab'], ['/how', 'How it works']];
const linkTo = 'inline-flex min-h-10 items-center gap-2 rounded-md px-2.5 font-medium whitespace-nowrap xl:max-[90rem]:px-2 text-muted transition-colors hover:text-ink aria-[current=page]:bg-wash aria-[current=page]:text-ink';
const WIDTH = 'mx-auto w-full max-w-[97.5rem] px-[clamp(1rem,4vw,4rem)]';

// Stays at the top of every page after signing in. The chosen server comes along to the
// pages that show one.
function TopBar({ serverId }) {
  const user = useSignedInUser();
  const { start } = useTour();
  const [theme, changeTheme] = useTheme();
  const { pathname } = useLocation();
  const servers = useServers().data;
  const open = servers?.flatMap(({ alerts }) => alerts).length;
  const hasServers = Boolean(servers?.length);
  const isDemo = user.role === 'demo';
  const isLivePage = pathname === '/dashboard' || (pathname.startsWith('/servers/') && pathname !== '/servers/new');
  return (
    <div className="sticky top-0 z-20 border-b border-line bg-page">
      <div className={`flex min-h-16 flex-wrap items-center gap-x-2 gap-y-1 py-2.5 ${WIDTH}`}>
        <Link to="/dashboard" className="wide mr-5 text-[1.3125rem] xl:max-[90rem]:mr-2 max-sm:mr-0 max-sm:text-lg font-[750]">Sentinel</Link>
        <nav aria-label="Main" className="relative flex min-w-0 gap-1 overflow-x-auto max-xl:order-last max-xl:w-full">
          <Link to={serverId && !isLivePage ? `/servers/${serverId}` : '/dashboard'} aria-current={isLivePage ? 'page' : undefined} className={linkTo}>Live</Link>
          {PAGES.map(([path, label]) => <NavLink key={path} to={{ pathname: path, search: serverId && path !== '/how' ? `?server=${serverId}` : '' }} className={linkTo}>{label}</NavLink>)}
          <NavLink to="/alerts" className={linkTo}>
            Alerts
            {open ? <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-warn px-1.5 text-sm font-semibold text-page">{open}<span className="sr-only"> open</span></span> : null}
          </NavLink>
          {isDemo ? null : <NavLink to="/account" className={linkTo}><Avatar user={user} />Account</NavLink>}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
          <span className="mr-1 max-sm:sr-only"><LiveSign /></span>
          {hasServers ? <Button look="primary" onClick={start} title="A walkthrough of the pages" className="max-sm:px-2.5">Present</Button> : null}
          <Button onClick={changeTheme} title={`Change to the ${theme === 'light' ? 'dark' : 'light'} look`} className="max-sm:px-2.5">{theme === 'light' ? 'Dark' : 'Light'}</Button>
          <Button onClick={signOut} className="max-sm:px-2.5">{isDemo ? 'Leave' : 'Sign out'}{isDemo ? <span className="sr-only"> the demo</span> : null}</Button>
        </div>
      </div>
    </div>
  );
}

// The title of a page, with the one sentence that matters, and what can be done here.
export function Heading({ title, text, note, actions, className = '' }) {
  return (
    <header className={className}>
      <h1 className={`wide max-w-[20ch] leading-none font-extrabold wrap-anywhere ${title.length > 40 ? 'text-[clamp(2rem,3.6vw,3.5rem)]' : 'text-[clamp(2.2rem,5.2vw,5rem)]'}`}>{title}</h1>
      {text ? <p className="mt-5 max-w-[62ch] text-lg text-muted">{text}</p> : null}
      {note ? <p className="mt-1 text-muted">{note}</p> : null}
      {actions ? <div className="mt-6 flex flex-wrap gap-3">{actions}</div> : null}
    </header>
  );
}

// "stage" replaces the title by something that fills the width of the window.
export default function Page({ tab, stage, serverId, children, ...heading }) {
  useTitle(tab ?? heading.title);
  return (
    <>
      <TopBar serverId={serverId} />
      {stage ?? <div className={`pt-8 sm:pt-11 ${WIDTH}`}><Heading {...heading} /></div>}
      <div className={`space-y-16 pt-8 pb-10 sm:space-y-20 ${WIDTH}`}>
        {children}
        <footer>
          <nav aria-label="More" className="flex flex-wrap gap-x-8 text-muted">
            <a href={SOURCE_URL} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Source code on GitHub</a>
            <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Privacy</Link>
          </nav>
        </footer>
      </div>
    </>
  );
}

export function LoadError({ title, error, onRetry }) {
  return <Page title={title} text={error.message} actions={<Button look="primary" onClick={onRetry}>Try again</Button>} />;
}
