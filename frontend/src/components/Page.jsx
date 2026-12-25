import { use, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { SOURCE_URL } from '../api.js';
import useTitle from '../lib/useTitle.js';
import { LiveContext, signOut, useServers, useSignedInUser } from '../queries.js';
import Button, { buttonClass } from './Button.jsx';

function LiveSign() {
  const isLive = use(LiveContext);
  return (
    <p role="status" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-sky-400/30 bg-slate-900/80 px-4 font-extrabold text-slate-300">
      <span className="relative grid size-2.5 place-items-center">
        {isLive ? <span className="absolute size-full animate-ping rounded-full bg-green-500" /> : null}
        <span className={`relative size-full rounded-full ${isLive ? 'bg-green-500' : 'bg-red-500'}`} />
      </span>
      {isLive ? 'Live' : 'Disconnected'}
    </p>
  );
}

function Avatar({ user }) {
  const [hasFailed, setFailed] = useState(false);
  if (user.picture && !hasFailed) {
    return <img src={user.picture} alt="" width="24" height="24" className="-ml-1.5 size-6 rounded-full" onError={() => setFailed(true)} />;
  }
  return <span className="-ml-1.5 grid size-6 place-items-center rounded-full bg-cyan-400/25 text-sm text-cyan-100" aria-hidden="true">{user.name.trim()[0]?.toUpperCase()}</span>;
}

const linkTo = `${buttonClass()} aria-[current=page]:border-cyan-300/60 aria-[current=page]:bg-cyan-400/15`;

function Navigation({ user }) {
  const open = useServers().data?.flatMap(({ alerts }) => alerts).length;
  return (
    <>
      <NavLink to="/dashboard" className={linkTo}>Dashboard</NavLink>
      <NavLink to="/alerts" className={linkTo}>
        Alerts
        {open ? <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-orange-200 px-1.5 text-sm text-orange-900">{open}<span className="sr-only"> open</span></span> : null}
      </NavLink>
      {user.role === 'demo' ? null : <NavLink to="/account" className={linkTo}><Avatar user={user} />Account</NavLink>}
    </>
  );
}

// The large panel at the top of every page after signing in.
function Header({ title, text, note, actions }) {
  const user = useSignedInUser();
  // Short titles stay on one line beside the buttons. Long names need more room.
  const size = title.length > 24 ? 'text-4xl' : 'text-[clamp(2.65rem,4.4vw,5.25rem)] xl:whitespace-nowrap';
  return (
    <header className="flex animate-rise flex-wrap items-center justify-between gap-x-8 gap-y-6 rounded-[18px] border border-line bg-surface p-6 sm:p-8.5 xl:min-h-48 xl:flex-nowrap">
      <div className="max-w-205 min-w-0 flex-1 basis-90 xl:min-w-min">
        <p className="eyebrow tracking-[0.08em] text-accent [text-shadow:0_0_18px_rgb(34_211_238/0.42)]">Sentinel AI Command Center</p>
        <h1 className={`mt-1 bg-linear-135 from-white via-cyan-300 to-violet-400 bg-clip-text pb-1 font-display leading-none font-black wrap-anywhere text-transparent ${size}`}>{title}</h1>
        {text ? <p className="mt-3 text-[1.08rem] leading-relaxed font-semibold text-[#b9c7d8]">{text}</p> : null}
        {note ? <p className="mt-1 text-muted">{note}</p> : null}
      </div>
      <nav aria-label="Main" className="flex flex-wrap items-center gap-3 xl:justify-end">
        <LiveSign />
        {actions}
        <Navigation user={user} />
        <Button onClick={signOut}>{user.role === 'demo' ? 'Leave the demo' : 'Sign out'}</Button>
      </nav>
    </header>
  );
}

export default function Page({ tab, children, ...header }) {
  useTitle(tab ?? header.title);
  return (
    <div className="mx-auto w-[min(100rem,100%-1.25rem)] space-y-4 pt-4 pb-8 sm:w-[min(100rem,100%-2.75rem)] sm:space-y-6 sm:pt-7">
      <Header {...header} />
      {children}
      <footer>
        <nav aria-label="More" className="flex flex-wrap justify-center gap-x-8 text-muted">
          <a href={SOURCE_URL} className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Source code on GitHub</a>
          <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">Privacy</Link>
        </nav>
      </footer>
    </div>
  );
}

export function LoadError({ title, error, onRetry }) {
  return <Page title={title} text={error.message} actions={<Button look="primary" onClick={onRetry}>Try again</Button>} />;
}
