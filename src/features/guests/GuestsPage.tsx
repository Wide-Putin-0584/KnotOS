import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
  StatCard,
  statusTone,
} from '../../components/ui'
import type { Guest } from '../../types/domain'
import {
  createGuest,
  deleteGuest,
  exportGuests,
  guestStats,
  issueRsvpLink,
  listGuests,
  setRsvp,
  updateGuest,
  type GuestInput,
} from './service'

export default function GuestsPage() {
  const { weddingId } = useParams()
  const [rows, setRows] = useState<Guest[]>([])
  const [editing, setEditing] = useState<Guest | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [side, setSide] = useState('')
  const [category, setCategory] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [link, setLink] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)

  const [rsvpTarget, setRsvpTarget] = useState<Guest | null>(null)
  const [rsvpChoice, setRsvpChoice] = useState<'accepted' | 'declined'>('accepted')
  const [rsvpCount, setRsvpCount] = useState('1')
  const [rsvpMeal, setRsvpMeal] = useState('')

  const [deleteTarget, setDeleteTarget] = useState<Guest | null>(null)

  const reload = useCallback(async () => {
    if (!weddingId) return
    const data = await listGuests(weddingId)
    setRows(data)
    setLoaded(true)
  }, [weddingId])

  useEffect(() => {
    void reload().catch((e) => {
      setError(e instanceof Error ? e.message : 'Unable to load guest list.')
      setLoaded(true)
    })
  }, [reload])

  async function action(fn: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await fn()
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : String((e as { message?: string }).message ?? e))
    } finally {
      setBusy(false)
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    const form = e.currentTarget
    const d = new FormData(form)
    const input: GuestInput = {
      name: String(d.get('name') ?? '').trim(),
      phone: String(d.get('phone') ?? ''),
      email: String(d.get('email') ?? ''),
      party_size: Number(d.get('party_size')),
      side: d.get('side') as Guest['side'],
      category: d.get('category') as Guest['category'],
      meal_preference: String(d.get('meal_preference') ?? ''),
    }
    await action(async () => {
      if (editing) await updateGuest(weddingId, editing.id, input)
      else await createGuest(weddingId, input)
      setEditing(null)
      form.reset()
    })
  }

  function openRsvpModal(guest: Guest) {
    setRsvpTarget(guest)
    const initialChoice = guest.rsvp === 'declined' ? 'declined' : 'accepted'
    setRsvpChoice(initialChoice)
    setRsvpCount(
      String(
        initialChoice === 'declined'
          ? 0
          : guest.attending_count > 0
            ? guest.attending_count
            : guest.party_size,
      ),
    )
    setRsvpMeal(guest.meal_preference ?? '')
  }

  async function handleSaveRsvp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId || !rsvpTarget) return
    const count = rsvpChoice === 'declined' ? 0 : Number(rsvpCount)
    if (Number.isNaN(count) || count < 0 || count > rsvpTarget.party_size) {
      setError(`Attending count must be between 0 and ${rsvpTarget.party_size}.`)
      return
    }
    await action(async () => {
      await setRsvp(weddingId, rsvpTarget.id, {
        rsvp: count > 0 && rsvpChoice === 'accepted' ? 'accepted' : 'declined',
        attending_count: rsvpChoice === 'accepted' ? count : 0,
        meal_preference: rsvpMeal.trim() || null,
      })
      setRsvpTarget(null)
    })
  }

  async function handleConfirmDelete() {
    if (!weddingId || !deleteTarget) return
    await action(async () => {
      await deleteGuest(weddingId, deleteTarget.id)
      if (editing?.id === deleteTarget.id) setEditing(null)
      setDeleteTarget(null)
    })
  }

  async function handleCopyLink() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      setCopiedLink(false)
    }
  }

  const totals = guestStats(rows)
  const filtered = rows.filter(
    (g) =>
      `${g.name} ${g.email ?? ''} ${g.phone ?? ''}`.toLowerCase().includes(query.toLowerCase()) &&
      (!status || g.rsvp === status) &&
      (!side || g.side === side) &&
      (!category || g.category === category),
  )

  function download() {
    const url = URL.createObjectURL(new Blob([exportGuests(filtered)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'seven-knot-guests.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Invited"
          value={totals.invited}
          subtext={`${rows.length} households listed`}
          icon={<Users size={18} />}
        />
        <StatCard
          label="Confirmed Attending"
          value={totals.confirmed}
          tone="lavender"
          subtext={
            totals.invited > 0
              ? `${Math.round((totals.confirmed / totals.invited) * 100)}% response confirmation`
              : 'No guests invited yet'
          }
          icon={<CheckCircle2 size={18} />}
        />
        <StatCard
          label="Pending RSVP"
          value={totals.pending}
          subtext="Awaiting family response"
          icon={<Clock size={18} />}
        />
        <StatCard
          label="Declined"
          value={totals.declined}
          subtext="Unable to attend"
          icon={<XCircle size={18} />}
        />
      </div>

      {error && (
        <ErrorState
          message={error}
          onRetry={() => {
            setError('')
            void reload()
          }}
        />
      )}

      <Card className="space-y-4">
        <CardHeader
          title={editing ? `Edit household — ${editing.name}` : 'Add guest household'}
          subtitle="Manage household seats, side, priority tier, and dietary notes."
          action={
            editing ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>
                Cancel editing
              </Button>
            ) : undefined
          }
        />

        <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" key={editing?.id ?? 'new'} onSubmit={save}>
          <Field label="Household Name">
            <Input required name="name" defaultValue={editing?.name} placeholder="e.g. Kapoor Family" />
          </Field>
          <Field label="Phone">
            <Input name="phone" defaultValue={editing?.phone ?? ''} placeholder="+91 98..." />
          </Field>
          <Field label="Email">
            <Input type="email" name="email" defaultValue={editing?.email ?? ''} placeholder="guest@example.com" />
          </Field>
          <Field label="Invited Party Size">
            <Input
              required
              type="number"
              min={Math.max(1, editing?.attending_count ?? 1)}
              name="party_size"
              defaultValue={editing?.party_size ?? 1}
            />
          </Field>
          <Field label="Side">
            <Select name="side" defaultValue={editing?.side ?? 'other'}>
              <option value="bride">Bride</option>
              <option value="groom">Groom</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Category">
            <Select name="category" defaultValue={editing?.category ?? 'family'}>
              <option value="family">Family</option>
              <option value="friends">Friends</option>
              <option value="vip">VIP</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Dietary Requirements" className="sm:col-span-2">
            <Input
              name="meal_preference"
              defaultValue={editing?.meal_preference ?? ''}
              placeholder="e.g. Pure Veg / Jain / Allergies"
            />
          </Field>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit" disabled={busy}>
              <Plus size={15} />
              {editing ? 'Update household' : 'Save household'}
            </Button>
            {editing && (
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Card>

      {link && (
        <AlertBanner tone="success">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold text-[#29211C]">Private RSVP invitation link generated</p>
              <Input
                readOnly
                aria-label="Invitation link"
                value={link}
                onFocus={(e) => e.target.select()}
                className="bg-white font-mono text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => void handleCopyLink()}>
                <Copy size={14} />
                {copiedLink ? 'Copied' : 'Copy link'}
              </Button>
              <a
                href={link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[#6F4E37] bg-[#6F4E37] px-3 py-1.5 text-xs font-medium text-white no-underline hover:bg-[#5A3E2B]"
              >
                <ExternalLink size={14} />
                Open invitation
              </a>
            </div>
          </div>
        </AlertBanner>
      )}

      <Card className="space-y-4">
        <CardHeader
          title="Households & RSVPs"
          subtitle={`Showing ${filtered.length} of ${rows.length} households`}
          action={
            <Button variant="secondary" size="sm" onClick={download} disabled={!filtered.length}>
              <Download size={14} />
              Export CSV
            </Button>
          }
        />

        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Search guests">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#615349]"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, email, or phone…"
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="RSVP Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All responses</option>
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="declined">Declined</option>
            </Select>
          </Field>
          <Field label="Side">
            <Select value={side} onChange={(e) => setSide(e.target.value)}>
              <option value="">All sides</option>
              <option value="bride">Bride</option>
              <option value="groom">Groom</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              <option value="family">Family</option>
              <option value="friends">Friends</option>
              <option value="vip">VIP</option>
              <option value="other">Other</option>
            </Select>
          </Field>
        </div>

        {!loaded ? (
          <LoadingSkeleton rows={4} label="Loading guests" />
        ) : !filtered.length ? (
          <EmptyState
            icon={<Users size={20} />}
            title="No households match"
            description="Adjust your search or add a new household above to begin inviting guests."
          />
        ) : (
          <DataTable headers={['Household', 'Classification', 'Attendance', 'Invitation', 'Actions']}>
            {filtered.map((g) => (
              <tr key={g.id} className="hover:bg-[#FAF9F7]">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#29211C]">{g.name}</div>
                  <div className="mt-0.5 text-xs text-[#615349]">
                    {[g.phone, g.email].filter(Boolean).join(' • ') || 'No contact added'}
                  </div>
                  {g.meal_preference && (
                    <div className="mt-0.5 text-xs text-[#6F4E37]">Diet: {g.meal_preference}</div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="neutral">{g.side}</Badge>
                    <Badge tone="lavender">{g.category}</Badge>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold tabular-nums">
                      {g.attending_count}/{g.party_size}
                    </span>
                    <Badge tone={statusTone(g.rsvp)}>{g.rsvp}</Badge>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {g.token_hash ? (
                    <Badge tone="lavender">Link issued</Badge>
                  ) : (
                    <Badge tone="neutral">Not issued</Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => setEditing(g)}>
                      Edit
                    </Button>
                    <Button
                      variant="lavender"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void action(async () => {
                          const r = await issueRsvpLink(weddingId!, g.id)
                          setLink(`${location.origin}/rsvp/${r.token}`)
                          setCopiedLink(false)
                        })
                      }
                    >
                      <Link2 size={13} />
                      Issue new link
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => openRsvpModal(g)}
                    >
                      <UserCheck size={13} />
                      Record RSVP
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => setDeleteTarget(g)}
                    >
                      <Trash2 size={13} />
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Card>

      <Modal
        open={Boolean(rsvpTarget)}
        title={rsvpTarget ? `Record RSVP — ${rsvpTarget.name}` : 'Record RSVP'}
        onClose={() => setRsvpTarget(null)}
      >
        {rsvpTarget && (
          <form className="space-y-4" onSubmit={handleSaveRsvp}>
            <p className="text-sm text-[#615349]">
              Invited party capacity: <strong className="text-[#29211C]">{rsvpTarget.party_size}</strong>{' '}
              guest{rsvpTarget.party_size === 1 ? '' : 's'}.
            </p>
            <Field label="Response">
              <Select
                value={rsvpChoice}
                onChange={(e) => {
                  const next = e.target.value as 'accepted' | 'declined'
                  setRsvpChoice(next)
                  if (next === 'declined') setRsvpCount('0')
                  else if (Number(rsvpCount) <= 0) setRsvpCount(String(rsvpTarget.party_size))
                }}
              >
                <option value="accepted">Accepted</option>
                <option value="declined">Declined</option>
              </Select>
            </Field>
            {rsvpChoice === 'accepted' && (
              <Field label={`Attending count (1–${rsvpTarget.party_size})`}>
                <Input
                  type="number"
                  required
                  min={1}
                  max={rsvpTarget.party_size}
                  value={rsvpCount}
                  onChange={(e) => setRsvpCount(e.target.value)}
                />
              </Field>
            )}
            <Field label="Dietary requirements (optional)">
              <Input
                value={rsvpMeal}
                onChange={(e) => setRsvpMeal(e.target.value)}
                placeholder="e.g. Vegetarian / No nuts"
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" disabled={busy} onClick={() => setRsvpTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save RSVP'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete guest household?"
        description={
          deleteTarget
            ? `Delete ${deleteTarget.name} and permanently invalidate their RSVP invitation link?`
            : ''
        }
        confirmLabel="Delete household"
        destructive
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
