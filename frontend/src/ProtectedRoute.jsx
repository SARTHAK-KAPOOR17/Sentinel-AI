import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="min-h-screen bg-[#060b18] text-slate-100">
        <div className="flex min-h-screen items-center justify-center">
          <div className="rounded-[2rem] border border-cyan-300/20 bg-slate-950/60 px-8 py-6 text-center shadow-[0_24px_80px_rgba(8,30,79,0.45)] backdrop-blur-[24px]">
            <h1 className="text-2xl font-semibold text-white">Sentinel AI</h1>
            <p className="mt-2 text-sm text-cyan-100">Loading dashboard...</p>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  return children;
}
