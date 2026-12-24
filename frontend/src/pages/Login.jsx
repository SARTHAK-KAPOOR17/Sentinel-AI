import { useContext, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import AnimatedBackground from '../components/AnimatedBackground';
import AuthContext from '../context/AuthContext';
import { getSignInOptions } from '../services/authService.js';

export default function Login() {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [available, setAvailable] = useState({});
  const { googleLogin, githubLogin, loginWithJwt, loginToDemo, signupWithJwt } = useContext(AuthContext);
  const navigate = useNavigate();

  useEffect(() => {
    getSignInOptions().then(setAvailable);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (!error) return;

    const messages = {
      google_not_configured: 'Google sign-in is not configured. Use email sign-in or create an account.',
      github_not_configured: 'GitHub sign-in is not configured. Use email sign-in or create an account.',
      email_in_use: 'An account already exists for this email. Sign in the way you first signed up.',
      google_auth: 'Google sign-in could not finish. Use email sign-in, or check backend network access.',
      github_auth: 'GitHub sign-in could not finish. Use email sign-in, or check backend network access.'
    };

    setFormError(messages[error] || 'Sign-in could not finish. Please try again.');
    params.delete('error');
    const nextSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
  }, []);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    setIsSubmitting(true);

    try {
      if (mode === 'signup') {
        await signupWithJwt(form);
      } else {
        await loginWithJwt(form);
      }
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const message = String(error.message || '').toLowerCase();

      if (mode === 'signup' && message.includes('already') && message.includes('exist')) {
        setMode('signin');
        setFormError('This email is already registered. Use Sign in with the same email and password.');
        return;
      }

      setFormError(error.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFormError('');
  };

  const handleDemo = async () => {
    setFormError('');
    setIsSubmitting(true);
    try {
      await loginToDemo();
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setFormError(error.message || 'Unable to open the demo. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleOAuthLogin = async (providerLogin) => {
    setFormError('');
    try {
      await providerLogin();
    } catch (error) {
      setFormError(error.message || 'Unable to start sign-in. Please try again.');
    }
  };

  return (
    <main className="auth-shell relative min-h-screen overflow-hidden bg-[#02050d] text-slate-100">
      <AnimatedBackground />
      <div className="dashboard-radar-sweep auth-radar-sweep" aria-hidden="true" />

      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_50%_45%,transparent_0%,rgba(2,5,13,0.2)_46%,rgba(0,0,0,0.68)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-40 bg-gradient-to-b from-black/45 to-transparent" />

      <div className="relative z-20 flex min-h-screen items-center justify-center px-6 py-10">
        <motion.div
          className="auth-card relative w-full max-w-[620px] overflow-hidden rounded-[2rem] border border-cyan-300/20 bg-white/5 p-10 shadow-[0_45px_120px_rgba(8,30,79,0.45)] ring-1 ring-cyan-400/10 backdrop-blur-[32px]"
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <div className="pointer-events-none absolute inset-0 rounded-[2rem] border border-cyan-400/30 shadow-[0_0_60px_rgba(34,211,238,0.22)]" />
          <motion.div
            className="pointer-events-none absolute inset-x-10 top-6 h-14 rounded-full bg-cyan-400/10 blur-3xl opacity-90"
            animate={{ opacity: [0.75, 0.92, 0.75], scale: [1, 1.05, 1] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="pointer-events-none absolute inset-x-8 top-0 h-1 rounded-full bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 blur-xl opacity-70" />
          <div className="pointer-events-none absolute inset-x-10 inset-y-10 bg-white/5 blur-xl" />
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(56,189,248,0.08),rgba(56,189,248,0.08)_1px,transparent_1px,transparent_22px),repeating-linear-gradient(90deg,rgba(255,255,255,0.06),rgba(255,255,255,0.06)_1px,transparent_1px,transparent_22px)] opacity-30 animate-pulse" />
          <div className="pointer-events-none absolute left-0 top-0 h-24 w-1/2 rounded-br-[3rem] bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute right-0 bottom-0 h-14 w-2/3 rounded-tl-[3rem] bg-cyan-200/5 blur-2xl opacity-90" />
          <div className="relative space-y-6">
            <div className="space-y-3 rounded-[1.75rem] border border-cyan-400/20 bg-slate-950/15 p-5 shadow-[inset_0_0_40px_rgba(14,165,233,0.08)]">
              <div className="flex items-center justify-between rounded-2xl border border-cyan-300/20 bg-slate-950/30 px-4 py-3 text-xs uppercase tracking-[0.35em] text-cyan-200 shadow-[0_0_24px_rgba(56,189,248,0.12)]">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(34,197,94,0.5)]" />
                  Sentinel AI
                </div>
                <span className="text-slate-400">Secure access</span>
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-white">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
                <p className="mt-1 text-sm leading-6 text-slate-400">{mode === 'signup' ? 'Set up your secure workspace access in a few seconds.' : 'Sign in to view your workspace and security insights.'}</p>
              </div>
            </div>
            {available.demo && (
              <button
                type="button"
                onClick={handleDemo}
                disabled={isSubmitting}
                className="w-full rounded-[1.75rem] border border-emerald-300/40 bg-emerald-400/10 px-5 py-4 text-left transition duration-300 hover:border-emerald-300/70 hover:bg-emerald-400/20 focus:outline-none focus:ring-2 focus:ring-emerald-300/40 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span className="block text-sm font-semibold leading-6 text-emerald-100">View the live demo</span>
                <span className="block text-xs text-slate-300">See real servers without an account. Read-only.</span>
              </button>
            )}
            {available.google && (
              <button onClick={() => handleOAuthLogin(googleLogin)} type="button" className="auth-oauth-button group flex w-full items-center justify-between gap-4 rounded-[1.75rem] border border-cyan-300/25 bg-slate-950/35 px-5 py-4 text-left text-slate-100 shadow-[0_18px_90px_rgba(56,189,248,0.12)] transition duration-300 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-slate-900/45 hover:shadow-[0_24px_120px_rgba(56,189,248,0.24)] focus:outline-none focus:ring-2 focus:ring-cyan-300/40">
                <span className="auth-provider-icon flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-950 shadow-sm">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M23.2 12.1c0-.8-.1-1.6-.2-2.4H12v4.5h6.3c-.3 1.8-1.5 3.2-3.2 4v3.3h5.2c3-2.8 4.7-6.8 4.7-9.4z" fill="#4285F4" />
                    <path d="M12 24c3.2 0 5.8-1 7.7-2.7l-5.2-3.3c-1.4.9-3.2 1.4-5.1 1.4-3.9 0-7.2-2.6-8.4-6.2H.6v3.9C2.6 20.8 7 24 12 24z" fill="#34A853" />
                    <path d="M3.6 14.2c-.2-.6-.4-1.2-.4-1.8s.1-1.2.4-1.8V6.7H.6A12 12 0 0 0 0 12c0 1.9.5 3.8 1.6 5.3l3-3.1z" fill="#FBBC05" />
                    <path d="M12 4.8c2 0 3.7.7 4.9 2.1l3.7-3.7C17.8.9 15.2 0 12 0 7 0 2.6 3.2.6 8.3l3 3.1C4.8 7.5 8.1 4.8 12 4.8z" fill="#EA4335" />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold leading-6">Continue with Google</span>
                  <span className="block text-xs text-slate-400">Sign in securely with Google</span>
                </span>
              </button>
            )}

            {available.github && (
              <button onClick={() => handleOAuthLogin(githubLogin)} type="button" className="auth-oauth-button group flex w-full items-center justify-between gap-4 rounded-[1.75rem] border border-cyan-300/25 bg-slate-950/35 px-5 py-4 text-left text-slate-100 shadow-[0_18px_90px_rgba(56,189,248,0.12)] transition duration-300 hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-slate-950/35 hover:shadow-[0_24px_120px_rgba(56,189,248,0.24)] focus:outline-none focus:ring-2 focus:ring-cyan-300/40">
                <span className="auth-provider-icon flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-[0_12px_50px_rgba(15,23,42,0.65)]">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2.2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.2-1.7-1.2-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 .1 1.6.7 1.9 1.2.1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.4-5.5-6.4 0-1.4.5-2.5 1.2-3.4-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.4 1.2.9-.2 1.9-.3 2.8-.3s1.9.1 2.8.3c2.4-1.5 3.4-1.2 3.4-1.2.6 1.6.2 2.8.1 3.1.8.9 1.2 2 1.2 3.4 0 5-2.8 6.1-5.5 6.4.4.3.8 1 .8 2.1v3.1c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-semibold leading-6">Continue with GitHub</span>
                  <span className="block text-xs text-slate-400">Sign in securely with GitHub</span>
                </span>
              </button>
            )}
            {(available.demo || available.google || available.github) && (
              <div className="flex items-center justify-center gap-3 text-xs uppercase tracking-[0.35em] text-slate-500">
                <span className="h-px w-14 bg-white/10" />
                or
                <span className="h-px w-14 bg-white/10" />
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="grid grid-cols-2 rounded-2xl border border-white/10 bg-slate-950/35 p-1 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`rounded-xl px-3 py-2 transition ${mode === 'signin' ? 'bg-cyan-400/20 text-cyan-100 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`rounded-xl px-3 py-2 transition ${mode === 'signup' ? 'bg-cyan-400/20 text-cyan-100 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  Create account
                </button>
              </div>

              {mode === 'signup' && (
                <label className="block text-sm font-medium text-slate-300">
                  Name
                  <input
                    type="text"
                    value={form.name}
                    onChange={updateField('name')}
                    className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                    placeholder="Your name"
                    autoComplete="name"
                    minLength={2}
                    required
                  />
                </label>
              )}

              <label className="block text-sm font-medium text-slate-300">
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={updateField('email')}
                  className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  placeholder="operator@company.com"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-300">
                Password
                <input
                  type="password"
                  value={form.password}
                  onChange={updateField('password')}
                  className="mt-3 w-full rounded-[1.5rem] border border-white/10 bg-slate-950/70 px-4 py-4 text-sm text-slate-100 outline-none transition duration-300 placeholder:text-slate-500 focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  placeholder="Minimum 8 characters"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  minLength={8}
                  required
                />
              </label>

              {formError && (
                <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                  {formError}
                </p>
              )}

              <motion.button
                type="submit"
                disabled={isSubmitting}
                whileHover={{ y: -2, scale: 1.01 }}
                className="inline-flex w-full items-center justify-center rounded-[1.5rem] bg-gradient-to-r from-cyan-400 via-slate-200 to-fuchsia-500 px-6 py-4 text-sm font-semibold text-slate-950 transition duration-300 hover:shadow-[0_25px_80px_rgba(56,189,248,0.34)] focus:outline-none focus:ring-2 focus:ring-cyan-400/30 disabled:cursor-not-allowed disabled:opacity-70"
                animate={{ boxShadow: ['0_20px_60px_rgba(56,189,248,0.22)', '0_28px_80px_rgba(56,189,248,0.34)', '0_20px_60px_rgba(56,189,248,0.22)'] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                {isSubmitting ? (mode === 'signup' ? 'Creating account...' : 'Signing in...') : (mode === 'signup' ? 'Create account' : 'Sign in')}
              </motion.button>
              <p className="text-center text-xs text-slate-500">
                {mode === 'signup' ? 'Already have an account? ' : 'New to Sentinel AI? '}
                <button type="button" onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')} className="font-medium text-cyan-300 transition hover:text-cyan-100">
                  {mode === 'signup' ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </form>
            <p className="text-center">
              <Link to="/privacy" className="text-slate-400 transition hover:text-slate-200">Privacy</Link>
            </p>
          </div>
        </motion.div>
      </div>
    </main>
  );
}
