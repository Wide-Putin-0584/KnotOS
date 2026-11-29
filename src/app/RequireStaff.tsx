import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export default function RequireStaff() {
  const { session, staff, loading, configured } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAF9F7] text-sm text-[#615349]">
        Loading Seven Knot workspace…
      </div>
    )
  }
  if (!configured) return <Navigate to="/login" replace />
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />
  if (!staff) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#FAF9F7] p-6">
        <div className="max-w-md rounded-2xl border border-[#E5E4E2] bg-white p-6 text-center shadow-sm">
          <img src="/assets/seven-knot-logo.png" alt="Seven Knot" className="mx-auto mb-3 h-14 w-auto" />
          <p role="alert" className="text-sm text-[#A62626]">
            This account does not have Seven Knot staff access.
          </p>
        </div>
      </main>
    )
  }
  return <Outlet />
}
