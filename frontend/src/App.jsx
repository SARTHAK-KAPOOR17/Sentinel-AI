import { lazy, Suspense } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { linkClass } from './components/Button.jsx';
import Footer from './components/Footer.jsx';
import Header, { ThemeButton } from './components/Header.jsx';
import Loading, { LoadError } from './components/Loading.jsx';
import Main from './components/Main.jsx';
import Landing from './pages/Landing.jsx';
import NotFound from './pages/NotFound.jsx';
import { useIsLoadingOptions, useUser } from './queries.js';

// Visitors do not download the pages that need an account, and the other way round.
const SignedIn = lazy(() => import('./SignedIn.jsx'));
const Overview = lazy(() => import('./pages/Overview.jsx'));
const Server = lazy(() => import('./pages/Server.jsx'));
const NewServer = lazy(() => import('./pages/NewServer.jsx'));
const Alerts = lazy(() => import('./pages/Alerts.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const SignUp = lazy(() => import('./pages/SignUp.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail.jsx'));
const Privacy = lazy(() => import('./pages/Privacy.jsx'));

function OpenPages({ user }) {
  const { pathname } = useLocation();
  const [target, label] = user ? ['/dashboard', 'Your servers'] : ['/', 'Sign in'];
  return (
    <>
      <Header home={user ? '/dashboard' : '/'}>
        <nav aria-label="Main" className="ml-auto">
          {pathname === '/' ? null : <Link to={target} className={`inline-flex min-h-11 items-center ${linkClass}`}>{label}</Link>}
        </nav>
        <ThemeButton />
      </Header>
      <Main>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Main>
      <Footer />
    </>
  );
}

// After signing in, people continue where they wanted to go, for example to the
// server that an email was about.
function ForVisitors({ user }) {
  const { state } = useLocation();
  return user ? <Navigate to={state?.from ?? '/dashboard'} replace /> : <Outlet />;
}

function ForUsers({ user }) {
  const { pathname, search } = useLocation();
  return user ? <SignedIn user={user} /> : <Navigate to="/" state={{ from: pathname + search }} replace />;
}

export default function App() {
  const { data: user, error, refetch } = useUser();
  // Several pages need the options. If they came later, the content would jump.
  const isLoadingOptions = useIsLoadingOptions();
  if (user === undefined && error) return <LoadError title="Sentinel does not answer." error={error} onRetry={refetch} />;
  if (user === undefined || isLoadingOptions) return <Loading />;

  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<OpenPages user={user} />}>
          <Route element={<ForVisitors user={user} />}>
            <Route path="/" element={<Landing />} />
            <Route path="/sign-up" element={<SignUp />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<ForUsers user={user} />}>
          <Route path="/dashboard" element={<Overview />} />
          <Route path="/servers/new" element={<NewServer />} />
          <Route path="/servers/:id" element={<Server />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/account" element={<Account />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
