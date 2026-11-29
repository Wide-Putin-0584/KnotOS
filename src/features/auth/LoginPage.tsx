import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../app/AuthProvider'
import { AlertBanner, Button, Field, Input } from '../../components/ui'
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
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: authError } = await supabase!.auth.signInWithPassword({ email, password })
    if (authError) {
      setError(authError.message)
    } else {
      const target = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname
      window.location.assign(target || '/')
    }
    setBusy(false)
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#FAF9F7] p-4 sm:p-6">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E5E4E2] bg-white shadow-[0_14px_40px_rgba(41,33,28,0.08)] md:grid-cols-12">
        <div className="relative hidden flex-col justify-between bg-[#E6E0F0] p-8 md:col-span-5 md:flex">
          <div className="space-y-2">
            <img
              src="/assets/seven-knot-logo.png"
              alt="Seven Knot"
              className="h-20 w-auto rounded-2xl bg-[#FAF9F7] p-2.5 shadow-xs"
            />
            <p className="font-sans pt-3 text-[13px] font-medium tracking-[0.1em] text-[#6F4E37]">
              The Royal Knot
            </p>
            <h2 className="font-editorial text-2xl font-normal text-[#29211C]">
              Every celebration, thoughtfully orchestrated.
            </h2>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-[#D6CBE8]">
            <img
              src="/assets/hero-floral-arch.jpg"
              alt="Wedding floral ceremony arch"
              className="h-44 w-full object-cover"
            />
          </div>

          <p className="mt-4 text-xs text-[#615349]">Jaipur · Udaipur · Agency Staff Portal</p>
        </div>

        <form onSubmit={submit} className="flex flex-col justify-center p-7 sm:p-10 md:col-span-7">
          <div className="mb-4 flex items-center gap-3 md:hidden">
            <img src="/assets/seven-knot-logo.png" alt="Seven Knot" className="h-12 w-auto" />
            <div>
              <div className="font-sans text-[12px] font-medium tracking-[0.1em] text-[#6F4E37]">
                The Royal Knot
              </div>
              <div className="font-editorial text-lg font-normal text-[#29211C]">Seven Knot</div>
            </div>
          </div>

          <p className="font-sans text-[12px] font-medium tracking-[0.1em] text-[#6F4E37]">
            Staff Workspace
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-normal text-[#29211C]">Welcome back</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#615349]">
            Sign in with your agency credentials to manage weddings, vendors and finances.
          </p>

          <div className="mt-6 space-y-4">
            <Field label="Staff email">
              <Input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="planner@theroyalknot.example"
              />
            </Field>

            <Field label="Password">
              <Input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>

            {error && <AlertBanner tone="danger">{error}</AlertBanner>}

            <Button type="submit" size="lg" disabled={busy} className="w-full">
              {busy ? 'Signing in…' : 'Sign in to Seven Knot'}
            </Button>
          </div>

          <Link
            to="/setup"
            className="mt-5 block text-center text-xs font-medium text-[#615349] no-underline hover:text-[#6F4E37] hover:underline"
          >
            Workspace setup help
          </Link>
        </form>
      </div>
    </main>
  )
}
