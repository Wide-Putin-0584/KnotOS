import { Link } from 'react-router-dom'
import { Network } from 'lucide-react'

export default function SetupPage() {
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
    <Network className="mb-5 h-8 w-8 text-indigo-600" /><h1 className="text-2xl font-semibold text-slate-900">Connect Supabase</h1>
    <p className="mt-3 text-sm leading-6 text-slate-600">Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase project URL and anon/publishable key, then restart the dev server.</p>
    <p className="mt-3 text-sm leading-6 text-slate-600">Apply the SQL migration in <code>supabase/migrations</code> before signing in.</p>
    <Link className="mt-6 inline-block text-sm font-medium text-indigo-700 hover:text-indigo-900" to="/login">Go to sign in</Link>
  </section></main>
}
