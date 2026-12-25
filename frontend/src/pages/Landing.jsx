import { Link, useLocation, useSearchParams } from 'react-router';
import * as api from '../api.js';
import Button, { buttonClass, linkClass } from '../components/Button.jsx';
import { SOURCE_URL } from '../components/Footer.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import ServerList from '../components/ServerList.jsx';
import SignInOptions from '../components/SignInOptions.jsx';
import { describeServers } from '../lib/words.js';
import { setUser, useAction, useDemo, useOptions } from '../queries.js';

// Signing in with Google or GitHub reports a problem in the address, as does leaving
// this site's own pages.
const MESSAGES = {
  google_not_configured: 'Signing in with Google is switched off. Use your email address instead.',
  github_not_configured: 'Signing in with GitHub is switched off. Use your email address instead.',
  google_auth: 'Signing in with Google did not work. Please try again.',
  github_auth: 'Signing in with GitHub did not work. Please try again.',
  email_in_use: 'There is already an account with this email address. Sign in the way you did before.',
  email_not_verified: 'Your account there has no confirmed email address. Confirm it there first, or create an account here.'
};
const NOTICES = { deleted: 'Your account and everything in it is deleted.' };

const POINTS = [
  ['It says what is wrong', 'Each machine gets one plain sentence and one piece of advice. The numbers and rules behind it are a click away.'],
  ['It writes only when it matters', 'A short spike is no alert. When a limit is crossed for a minute, you get one email, and another when it is over.'],
  ['It does not lose readings', 'When the connection fails, the agent keeps the last hour of readings and sends them later.']
];

function SignInForm() {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const { email } = useOptions();
  const signIn = useAction(api.signIn, setUser);
  const code = params.get('error');
  const notice = NOTICES[params.get('notice')] ?? (state?.from ? 'Sign in to see this page.' : null);

  return (
    <section aria-labelledby="sign-in" className="space-y-5 rounded-xl border border-line bg-surface p-6">
      <h2 id="sign-in" className="text-2xl">Sign in</h2>
      {notice && !signIn.error ? <p role="status">{notice}</p> : null}
      <FormError error={signIn.error ?? (code && (MESSAGES[code] ?? 'Signing in did not work. Please try again.'))} />
      <SignInOptions />
      <form onSubmit={onSubmit(signIn.mutate)} className="space-y-4">
        <Field label="Email address" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Button type="submit" look="primary" isBusy={signIn.isPending} className="w-full">Sign in</Button>
      </form>
      {email ? <p><Link to="/forgot-password" className={linkClass}>Forgot your password?</Link></p> : null}
    </section>
  );
}

function DemoServers({ servers, activity }) {
  const { title, text } = describeServers(servers);
  return (
    <>
      <p className="mt-1 mb-6 max-w-2xl text-lg">
        <strong>{title}</strong> {text} These are real machines, and their readings are renewed every few seconds.
      </p>
      <ServerList servers={servers} activity={activity} isLink={false} />
    </>
  );
}

function LiveDemo() {
  const { data, isError } = useDemo(true);
  if (data ? !data.servers.length : isError) return null;
  // The space is taken from the start, so that nothing jumps when the readings arrive.
  return (
    <section aria-labelledby="demo" className="min-h-80 border-t border-line py-10">
      <h2 id="demo" className="text-2xl">The demo, right now</h2>
      {data ? <DemoServers {...data} /> : null}
    </section>
  );
}

export default function Landing() {
  const { demo } = useOptions();
  const openDemo = useAction(api.openDemo, setUser);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
      <title>Sentinel AI: know when a server needs you</title>
      <div className="grid items-center gap-x-16 gap-y-10 py-10 md:grid-cols-[1fr_24rem] md:py-16">
        <div className="max-w-xl space-y-6">
          <h1 className="text-4xl leading-tight sm:text-5xl sm:leading-tight">Know when a server needs you.</h1>
          <p className="text-xl">Sentinel watches your machines, and tells you in plain words whether they are fine, or what is wrong and what to do.</p>
          <div className="flex flex-wrap gap-3">
            {demo ? <Button look="primary" onClick={() => openDemo.mutate()} isBusy={openDemo.isPending}>Open the live demo</Button> : null}
            <Link to="/sign-up" className={buttonClass()}>Create an account</Link>
          </div>
          <FormError error={openDemo.error} />
        </div>
        <SignInForm />
      </div>

      {demo ? <LiveDemo /> : null}

      <section aria-label="What it does" className="grid gap-x-12 gap-y-8 border-t border-line py-10 md:grid-cols-3">
        {POINTS.map(([title, text]) => (
          <div key={title}>
            <h2 className="text-xl">{title}</h2>
            <p className="mt-1.5">{text}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="inside" className="border-t border-line py-10">
        <h2 id="inside" className="text-xl">How it is built</h2>
        <p className="mt-1.5 max-w-3xl">
          A small Python agent sends readings to a Node.js API. PostgreSQL keeps them, Redis answers what is asked often, and Socket.IO brings changes to this React page without reloading it.
          Every change is tested in containers before it goes live. <a href={SOURCE_URL} className={linkClass}>Read the code on GitHub</a>
        </p>
      </section>
    </div>
  );
}
