import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import Card from '../components/Card.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
import Hall from '../components/Hall.jsx';
import SignInOptions from '../components/SignInOptions.jsx';
import { wantsLessMotion } from '../lib/motion.js';
import { LENGTH, practiceHall } from '../lib/practice.js';
import { toRack } from '../lib/rack.js';
import { byUrgency, describeServers } from '../lib/words.js';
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
const SIGNS = { quiet: ['●', 'text-good'], warn: ['▲', 'text-warn'], bad: ['■', 'text-bad'] };
const VIEW = { pos: [-3.6, 1.2, 8.2], look: [0.8, 1.45, 0], x: -0.14 };
const MINUTE = 900;
const MOST_RACKS = 6;

// Behind the form stand the real servers of the demo. Without a demo, or before it has
// answered, a made-up failure is played there.
function Backdrop({ servers }) {
  const [minute, setMinute] = useState(44);
  const isPractice = !servers?.length;
  useEffect(() => {
    if (!isPractice || wantsLessMotion()) return undefined;
    const timer = setInterval(() => setMinute((now) => (now + 1) % (LENGTH + 1)), MINUTE);
    return () => clearInterval(timer);
  }, [isPractice]);
  const racks = useMemo(() => {
    if (isPractice) return practiceHall('leak', minute).map(toRack);
    return servers.toSorted(byUrgency).slice(0, MOST_RACKS).toSorted((a, b) => a.name.localeCompare(b.name)).map(toRack);
  }, [servers, isPractice, minute]);
  return <Hall racks={racks} view={VIEW} hasBackdrop className="absolute inset-0 -z-20" />;
}

function DemoButton({ servers }) {
  const open = useAction(api.openDemo, setUser);
  const { tone = 'quiet', title = 'See real servers without an account.' } = servers?.length ? describeServers(servers) : {};
  const [sign, color] = SIGNS[tone];
  return (
    <>
      <button type="button" onClick={() => open.mutate()} disabled={open.isPending} className="w-full rounded-md border border-line px-4 py-2.5 text-left transition-colors hover:bg-wash disabled:cursor-wait disabled:opacity-60">
        <span className="block font-semibold">View the live demo</span>
        <span className="flex items-center gap-2 text-[0.9375rem] text-muted"><span className={`text-xs ${color}`} aria-hidden="true">{sign}</span>{title}</span>
      </button>
      <FormError error={open.error} />
    </>
  );
}

export default function SignIn({ isNew = false }) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const { demo, google, github, email } = useOptions();
  const servers = useDemo().data?.servers;
  const signIn = useAction(api.signIn, setUser);
  const signUp = useAction(api.signUp, setUser);
  const send = isNew ? signUp : signIn;
  const code = params.get('error');
  const notice = NOTICES[params.get('notice')] ?? (state?.from ? 'Sign in to see this page.' : null);

  return (
    <div className="dark relative isolate grid min-h-dvh items-center gap-8 overflow-hidden bg-page px-[clamp(1.25rem,5vw,5rem)] py-8 text-ink lg:grid-cols-[minmax(0,1fr)_27rem] lg:gap-16 lg:py-12">
      <Backdrop servers={servers} />
      <div className="shade absolute inset-0 -z-10" />
      <div className="lg:self-start">
        <Link to="/" className="wide text-xl font-extrabold">Sentinel</Link>
        <p className="wide mt-6 max-w-[10ch] text-[clamp(2.6rem,5.4vw,5.25rem)] leading-none font-extrabold lg:mt-12">Walk into the hall.</p>
        <p className="mt-5 max-w-[32ch] text-[1.1875rem]">{servers?.length ? 'What you see here is real, and from this moment.' : 'The servers here are made up. Yours can take their place.'}</p>
      </div>
      <Card tab={isNew ? 'Create an account' : 'Sign in'} title={isNew ? 'Create your account' : 'Sign in'}>
        {notice && !send.error ? <p role="status" className="rounded-md bg-wash px-4 py-3">{notice}</p> : null}
        <FormError error={code && (MESSAGES[code] ?? 'Signing in did not work. Please try again.')} />
        <SignInOptions />
        {demo ? <DemoButton servers={servers} /> : null}
        {demo || google || github ? <p className="text-muted">or use your email</p> : null}
        <form onSubmit={onSubmit(send.mutate)} className="space-y-4">
          {isNew ? <Field label="Name" name="name" autoComplete="name" minLength={2} maxLength={80} required /> : null}
          <Field label="Email address" name="email" type="email" autoComplete="username" required />
          <Field label="Password" name="password" type="password" hint={isNew ? 'At least 8 characters' : undefined} autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 8 : undefined} required />
          <FormError error={send.error} />
          <Button type="submit" look="bright" isBusy={send.isPending}>{isNew ? 'Create account' : 'Sign in'}</Button>
        </form>
        <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-muted">
          <span>{isNew ? 'Already have an account? ' : 'New here? '}<Link to={isNew ? '/login' : '/sign-up'} state={state} className={linkClass}>{isNew ? 'Sign in' : 'Create an account'}</Link></span>
          {email && !isNew ? <Link to="/forgot-password" className={linkClass}>Forgot your password?</Link> : null}
        </p>
      </Card>
    </div>
  );
}
