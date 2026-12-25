import { Link, useLocation, useSearchParams } from 'react-router';
import * as api from '../api.js';
import Button, { linkClass } from '../components/Button.jsx';
import Card from '../components/Card.jsx';
import { Field, FormError, onSubmit } from '../components/Form.jsx';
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
const LIGHTS = { quiet: 'bg-emerald-400', warn: 'bg-amber-400', bad: 'bg-red-400' };

function DemoButton() {
  const open = useAction(api.openDemo, setUser);
  const servers = useDemo().data?.servers;
  const { tone = 'quiet', title = 'See real servers without an account.' } = servers?.length ? describeServers(servers) : {};
  return (
    <>
      <button
        type="button"
        onClick={() => open.mutate()}
        disabled={open.isPending}
        className="w-full rounded-[1.75rem] border border-emerald-300/40 bg-emerald-400/12 px-5 py-4 text-left transition duration-300 hover:border-emerald-300/70 hover:bg-emerald-400/20 disabled:cursor-wait disabled:opacity-60"
      >
        <span className="block font-semibold text-emerald-100">View the live demo</span>
        <span className="mt-0.5 block text-slate-300">Real servers, right now. No account needed.</span>
        <span className="mt-1.5 flex items-center gap-2.5 text-emerald-100">
          <span className={`size-2 shrink-0 animate-glow rounded-full ${LIGHTS[tone]}`} />
          {title}
        </span>
      </button>
      <FormError error={open.error} />
    </>
  );
}

const TAB = 'grid min-h-10 place-items-center rounded-xl text-slate-300 transition hover:text-white aria-[current=page]:bg-cyan-400/20 aria-[current=page]:text-cyan-100';

export default function SignIn({ isNew = false }) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const { demo, google, github, email } = useOptions();
  const signIn = useAction(api.signIn, setUser);
  const signUp = useAction(api.signUp, setUser);
  const send = isNew ? signUp : signIn;
  const code = params.get('error');
  const notice = NOTICES[params.get('notice')] ?? (state?.from ? 'Sign in to see this page.' : null);

  return (
    <Card
      tab={isNew ? 'Create an account' : 'Sign in'}
      title={isNew ? 'Create your account' : 'Welcome back'}
      text={isNew ? 'Set up your secure workspace access in a few seconds.' : 'Sign in to view your workspace and security insights.'}
    >
      {notice && !send.error ? <p role="status" className="rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3">{notice}</p> : null}
      <FormError error={code && (MESSAGES[code] ?? 'Signing in did not work. Please try again.')} />
      {demo ? <DemoButton /> : null}
      <SignInOptions />
      {demo || google || github ? (
        <p className="flex items-center justify-center gap-3 text-xs tracking-[0.35em] text-slate-400 uppercase before:h-px before:w-14 before:bg-white/15 after:h-px after:w-14 after:bg-white/15">or</p>
      ) : null}
      <nav aria-label="Account" className="grid grid-cols-2 rounded-2xl border border-white/10 bg-slate-950/35 p-1 font-medium">
        <Link to="/" state={state} aria-current={isNew ? undefined : 'page'} className={TAB}>Sign in</Link>
        <Link to="/sign-up" state={state} aria-current={isNew ? 'page' : undefined} className={TAB}>Create account</Link>
      </nav>
      <form onSubmit={onSubmit(send.mutate)} className="space-y-4">
        {isNew ? <Field label="Name" name="name" placeholder="Your name" autoComplete="name" minLength={2} maxLength={80} required /> : null}
        <Field label="Email address" name="email" type="email" placeholder="operator@company.com" autoComplete="username" required />
        <Field
          label="Password"
          name="password"
          type="password"
          placeholder={isNew ? 'At least 8 characters' : 'Your password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? 8 : undefined}
          required
        />
        {email && !isNew ? <p className="text-right"><Link to="/forgot-password" className={linkClass}>Forgot your password?</Link></p> : null}
        <FormError error={send.error} />
        <Button type="submit" look="bright" isBusy={send.isPending}>{isNew ? 'Create account' : 'Sign in'}</Button>
      </form>
      <p className="text-center text-slate-300">
        {isNew ? 'Already have an account? ' : 'New to Sentinel AI? '}
        <Link to={isNew ? '/' : '/sign-up'} state={state} className={linkClass}>{isNew ? 'Sign in instead' : 'Create an account'}</Link>
      </p>
      <p className="text-center"><Link to="/privacy" className="inline-flex min-h-6 items-center text-slate-300 hover:text-white hover:underline">Privacy</Link></p>
    </Card>
  );
}
