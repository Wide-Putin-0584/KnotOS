import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Building2, Pencil, Search, Store } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  StatCard,
} from '../../components/ui'
import { listWeddings } from '../crm/service'
import { formatDateIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import type { UUID, Vendor, Wedding } from '../../types/domain'
import {
  createVendor,
  listVendorDirectoryStats,
  listVendors,
  updateVendor,
  type VendorDirectoryStats,
} from './service'

const VENDOR_CATEGORIES = [
  'catering',
  'decoration',
  'photography',
  'videography',
  'dj',
  'makeup',
  'transport',
  'florals',
  'lighting',
  'sound',
  'entertainment',
  'hospitality',
  'venue',
  'other',
] as const

function categoryLabel(cat: string): string {
  return cat === 'dj' ? 'DJ' : cat.charAt(0).toUpperCase() + cat.slice(1).replace(/_/g, ' ')
}

export default function GlobalVendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [stats, setStats] = useState<Map<UUID, VendorDirectoryStats>>(new Map())
  const [weddings, setWeddings] = useState<Wedding[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<UUID | null>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>('catering')
  const [contactName, setContactName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [formError, setFormError] = useState('')

  const loadAll = useCallback(async () => {
    try {
      setError('')
      const [vendorRows, statsMap, weddingRows] = await Promise.all([
        listVendors(),
        listVendorDirectoryStats(),
        listWeddings(),
      ])
      setVendors(vendorRows)
      setStats(statsMap)
      setWeddings(weddingRows)
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to load vendors.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vendors.filter((v) => {
      if (categoryFilter !== 'all' && v.category !== categoryFilter) return false
      if (!q) return true
      return (
        v.name.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        (v.contact_name ?? '').toLowerCase().includes(q) ||
        (v.phone ?? '').toLowerCase().includes(q)
      )
    })
  }, [vendors, search, categoryFilter])

  const totalAwards = useMemo(() => {
    let count = 0
    for (const s of stats.values()) count += s.awardedCount
    return count
  }, [stats])

  function openNew() {
    setEditingId(null)
    setName('')
    setCategory('catering')
    setContactName('')
    setPhone('')
    setEmail('')
    setFormError('')
    setFeedback('')
    setFormOpen(true)
  }

  function openEdit(v: Vendor) {
    setEditingId(v.id)
    setName(v.name)
    setCategory(v.category)
    setContactName(v.contact_name ?? '')
    setPhone(v.phone ?? '')
    setEmail(v.email ?? '')
    setFormError('')
    setFeedback('')
    setFormOpen(true)
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError('')
    setFeedback('')
    try {
      setBusy(true)
      if (editingId) {
        await updateVendor(editingId, {
          name,
          category,
          contact_name: contactName || null,
          phone: phone || null,
          email: email || null,
        })
        setFeedback(`Updated vendor "${name.trim()}".`)
      } else {
        await createVendor({
          name,
          category,
          contact_name: contactName || null,
          phone: phone || null,
          email: email || null,
        })
        setFeedback(`Added "${name.trim()}" to agency roster.`)
      }
      setFormOpen(false)
      setEditingId(null)
      await loadAll()
    } catch (err) {
      setFormError(err instanceof AppError ? err.message : 'Unable to save vendor.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingSkeleton rows={5} label="Loading vendor directory" />
  if (error) return <ErrorState message={error} onRetry={() => void loadAll()} />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Agency Roster"
        title="Vendors & Live Operations"
        subtitle="Manage preferred agency vendors, track punctuality metrics, and open wedding-specific quote comparisons."
        action={
          <Button onClick={openNew}>
            <Building2 size={16} /> Add vendor
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Directory Vendors"
          value={vendors.length}
          subtext="Verified across all service categories"
          icon={<Store size={19} />}
        />
        <StatCard
          label="Active Awards"
          value={totalAwards}
          subtext="Selected across agency weddings"
        />
        <StatCard
          label="Active Weddings"
          value={weddings.length}
          subtext="Select below for quotations & live check-ins"
        />
      </div>

      {feedback && <AlertBanner tone="success">{feedback}</AlertBanner>}

      {formOpen && (
        <Card>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSave}>
            <div className="col-span-full flex items-center justify-between gap-2">
              <h2 className="font-editorial text-xl font-semibold">
                {editingId ? 'Edit directory vendor' : 'New directory vendor'}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
            </div>
            <Field label="Vendor business name *">
              <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Royal Caterers" />
            </Field>
            <Field label="Category *">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Contact name">
              <Input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Point of contact" />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." />
            </Field>
            <Field label="Email" className="sm:col-span-2">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="bookings@vendor.example" />
            </Field>
            {formError && <p role="alert" className="col-span-full text-sm text-[#A62626]">{formError}</p>}
            <div className="col-span-full">
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : editingId ? 'Save vendor changes' : 'Create vendor'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Jump to Wedding Quote Sourcing & Live Ops */}
      <Card className="space-y-4">
        <CardHeader
          title="Wedding Sourcing & Live Command"
          subtitle="Open any wedding to compare vendor quotes or manage day-of check-ins"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {weddings.map((w) => (
            <div
              key={w.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-editorial text-base font-semibold text-[#29211C]">
                    {w.couple_name}
                  </span>
                  <Badge tone="lavender">{w.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-[#615349]">
                  {w.city} · {formatDateIST(w.start_date)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/weddings/${w.id}/vendors`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white px-3 py-1.5 text-xs font-medium text-[#6F4E37] no-underline hover:border-[#6F4E37]/40"
                >
                  Quotations <ArrowUpRight size={13} />
                </Link>
                <Link
                  to={`/weddings/${w.id}/live`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#E6E0F0] px-3 py-1.5 text-xs font-medium text-[#29211C] no-underline hover:bg-[#D6CBE8]"
                >
                  Live Ops <ArrowUpRight size={13} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Agency Directory */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <CardHeader title="Vendor Directory" subtitle="Shared agency vendor list" />
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search directory">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[#615349]" />
                <Input
                  type="search"
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, contact, phone…"
                />
              </div>
            </Field>
            <Field label="Category">
              <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All categories</option>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching vendors"
            description="Adjust your search or category filter, or add a new vendor."
          />
        ) : (
          <DataTable headers={['Vendor', 'Category', 'Contact', 'Awards', 'On-time', 'Incidents', 'Action']}>
            {filtered.map((vendor) => {
              const st = stats.get(vendor.id)
              return (
                <tr key={vendor.id} className="hover:bg-[#FAF9F7]">
                  <td className="px-4 py-3 font-medium">{vendor.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone="neutral">{categoryLabel(vendor.category)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#615349]">
                    <div className="font-medium text-[#29211C]">{vendor.contact_name || '—'}</div>
                    <div>{[vendor.phone, vendor.email].filter(Boolean).join(' · ') || 'No contact info'}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{st?.awardedCount ?? 0}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {st && st.onTimePct !== null
                      ? `${st.onTimePct}% (${st.onTimeCount}/${st.onTimeCount + st.lateCount})`
                      : 'No arrivals'}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{st?.incidentCount ?? 0}</td>
                  <td className="px-4 py-3">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(vendor)}>
                      <Pencil size={13} /> Edit
                    </Button>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </Card>
    </div>
  )
}
