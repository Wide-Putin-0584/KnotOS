import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldCheck, UserCheck } from 'lucide-react'
import { useAuth } from '../../app/AuthProvider'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
} from '../../components/ui'
import { listStaff } from '../crm/service'
import { AppError } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import type { Staff } from '../../types/domain'

export default function SettingsPage() {
  const { session, staff } = useAuth()
  const navigate = useNavigate()
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listStaff()
      .then((rows) => {
        if (active) setStaffList(rows)
      })
      .catch((err) => {
        if (active) setError(err instanceof AppError ? err.message : 'Unable to load staff profiles.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSignOut() {
    await supabase?.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Agency Configuration"
        title="Workspace Settings"
        subtitle="Authenticated staff session, team directory, and canonical Seven Knot operational policies."
        action={
          <Button variant="danger" onClick={() => void handleSignOut()}>
            <LogOut size={16} /> Sign out
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <CardHeader title="Authenticated Staff Profile" />
          <dl className="grid gap-3 text-sm">
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Display name</dt>
              <dd className="font-semibold text-[#29211C]">{staff?.display_name ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Workspace role</dt>
              <dd>
                <Badge tone="mocha">{staff?.role ?? 'staff'}</Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Account email</dt>
              <dd className="text-[#29211C]">{session?.user.email ?? '—'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#615349]">Security boundary</dt>
              <dd className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6F4E37]">
                <ShieldCheck size={14} /> RLS staff-authenticated session
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-4">
          <CardHeader title="Agency Operating Defaults" subtitle="Locked invariants enforced by PostgreSQL RPCs" />
          <dl className="grid gap-3 text-sm">
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Operating Brand</dt>
              <dd className="font-semibold">Seven Knot (The Royal Knot)</dd>
            </div>
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Calendar Timezone</dt>
              <dd>Asia/Kolkata (IST)</dd>
            </div>
            <div className="flex items-center justify-between border-b border-[#E5E4E2] pb-2">
              <dt className="text-[#615349]">Default Milestone Split</dt>
              <dd className="tabular-nums">30% Booking / 50% Advance / 20% Final</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#615349]">Confirmation Checklist</dt>
              <dd>30 automated planning tasks (T01–T30)</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="space-y-4">
        <CardHeader title="Authorized Agency Team" subtitle="Staff members provisioned in staff_profiles" />
        {loading ? (
          <LoadingSkeleton rows={2} label="Loading staff list" />
        ) : error ? (
          <ErrorState message={error} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {staffList.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-4 py-3"
              >
                <div className="flex items-center gap-2.5">
                  <UserCheck size={16} className="text-[#6F4E37]" />
                  <span className="font-medium text-[#29211C]">{member.display_name}</span>
                </div>
                <Badge tone="lavender">{member.role}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
