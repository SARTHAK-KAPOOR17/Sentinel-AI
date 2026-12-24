import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Privacy from './pages/Privacy';
import { useAuth } from './hooks/useAuth';

function HomeRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="min-h-screen bg-[#060b18] text-slate-100">
        <div className="flex min-h-screen items-center justify-center">
          <div className="rounded-[2rem] border border-cyan-300/20 bg-slate-950/60 px-8 py-6 text-center shadow-[0_24px_80px_rgba(8,30,79,0.45)] backdrop-blur-[24px]">
            <h1 className="text-2xl font-semibold text-white">Sentinel AI</h1>
            <p className="mt-2 text-sm text-cyan-100">Loading workspace...</p>
          </div>
        </div>
      </main>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Login />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
