import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../app/AuthProvider'
import { supabase } from '../../lib/supabase'

export default function LoginPage() {
  const { session, configured } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (session) return <Navigate to="/" replace />
  if (!configured || !supabase) return <Navigate to="/setup" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('')
    const { error: authError } = await supabase!.auth.signInWithPassword({ email, password })
    if (authError) setError(authError.message)
    else { const target = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname; window.location.assign(target || '/') }
    setBusy(false)
  }

  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
    <p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">KnotOS</p><h1 className="mt-3 text-2xl font-semibold text-slate-900">Welcome back</h1><p className="mt-2 text-sm text-slate-500">Sign in to your workspace.</p>
    <label className="mt-7 block text-sm font-medium text-slate-700">Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" /></label>
    <label className="mt-4 block text-sm font-medium text-slate-700">Password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" /></label>
    {error && <p role="alert" className="mt-4 text-sm text-rose-600">{error}</p>}
    <button disabled={busy} className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in'}</button>
    <Link to="/setup" className="mt-5 block text-center text-xs text-slate-500 hover:text-slate-800">Setup help</Link>
  </form></main>
}
