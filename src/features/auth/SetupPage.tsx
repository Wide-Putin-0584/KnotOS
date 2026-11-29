import { Link } from 'react-router-dom'
import { Network } from 'lucide-react'
import { Card } from '../../components/ui'

export default function SetupPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#FAF9F7] p-6">
      <Card className="max-w-lg space-y-4 p-8">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[#E6E0F0] text-[#6F4E37]">
            <Network size={20} />
          </span>
          <h1 className="font-editorial text-2xl font-semibold text-[#29211C]">
            Connect Seven Knot Database
          </h1>
        </div>
        <p className="text-sm leading-6 text-[#615349]">
          Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase project URL and publishable/anon
          key, then restart the dev server.
        </p>
        <p className="text-sm leading-6 text-[#615349]">
          Ensure migrations in <code>supabase/migrations</code> (001–005) and staff profiles are provisioned before
          signing in.
        </p>
        <Link className="inline-block text-sm font-semibold text-[#6F4E37] no-underline hover:underline" to="/login">
          Return to sign in →
        </Link>
      </Card>
    </main>
  )
}
