import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import Button from './components/Button.jsx';
import Card from './components/Card.jsx';
import Loading from './components/Loading.jsx';
import Main from './components/Main.jsx';
import Story from './components/Story.jsx';
import NotFound from './pages/NotFound.jsx';
import SignIn from './pages/SignIn.jsx';
import { useIsLoadingOptions, UserContext, useUser } from './queries.js';

// Visitors do not download the pages that need an account, and the other way round.
const SignedIn = lazy(() => import('./SignedIn.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const NewServer = lazy(() => import('./pages/NewServer.jsx'));
const Alerts = lazy(() => import('./pages/Alerts.jsx'));
const Parameters = lazy(() => import('./pages/Parameters.jsx'));
const Decisions = lazy(() => import('./pages/Decisions.jsx'));
const Replay = lazy(() => import('./pages/Replay.jsx'));
const Lab = lazy(() => import('./pages/Lab.jsx'));
const How = lazy(() => import('./pages/How.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail.jsx'));
const Privacy = lazy(() => import('./pages/Privacy.jsx'));

// These fill the window themselves. The others are one card each.
const FULL = ['/', '/login', '/sign-up'];

function OpenPages({ children }) {
  const isFull = FULL.includes(useLocation().pathname) && !children;
  return (
    <Main>
      <Suspense fallback={<Loading />}>
        {isFull ? <Outlet /> : <div className="grid min-h-dvh place-items-center px-3 py-6 sm:px-6 sm:py-8">{children ?? <Outlet />}</div>}
      </Suspense>
    </Main>
  );
}

// Signing in with Google or GitHub comes back here if something goes wrong.
function Start() {
  const { search } = useLocation();
  return new URLSearchParams(search).has('error') ? <Navigate to={`/login${search}`} replace /> : <Story />;
}

// After signing in, people continue where they wanted to go, for example to the
// server that an email was about.
function ForVisitors({ user }) {
  const { state } = useLocation();
  return user ? <Navigate to={state?.from ?? '/dashboard'} replace /> : <Outlet />;
}

function ForUsers({ user }) {
  const { pathname, search } = useLocation();
  return user ? <UserContext value={user}><SignedIn /></UserContext> : <Navigate to="/login" state={{ from: pathname + search }} replace />;
}

export default function App() {
  const { data: user, error, refetch } = useUser();
  // Several pages need the options. If they came later, the content would jump.
  const isLoadingOptions = useIsLoadingOptions();
  if (user === undefined && error) {
    return (
      <OpenPages>
        <Card title="Sentinel does not answer" text={error.message}><Button look="bright" onClick={refetch}>Try again</Button></Card>
      </OpenPages>
    );
  }
  if (user === undefined || isLoadingOptions) return <Loading />;

  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<OpenPages />}>
          <Route element={<ForVisitors user={user} />}>
            <Route path="/" element={<Start />} />
            <Route path="/login" element={<SignIn />} />
            <Route path="/sign-up" element={<SignIn isNew />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<ForUsers user={user} />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/servers/new" element={<NewServer />} />
          <Route path="/servers/:id" element={<Dashboard />} />
          <Route path="/parameters" element={<Parameters />} />
          <Route path="/decisions" element={<Decisions />} />
          <Route path="/replay" element={<Replay />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/how" element={<How />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/account" element={<Account />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
