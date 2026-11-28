import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export default function RequireStaff() {
  const { session, staff, loading, configured } = useAuth()
  const location = useLocation()
  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading KnotOS…</div>
  if (!configured) return <Navigate to="/login" replace />
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />
  if (!staff) return <main className="grid min-h-screen place-items-center p-6"><p role="alert">This account does not have KnotOS staff access.</p></main>
  return <Outlet />
}
