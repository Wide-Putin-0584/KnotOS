import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { ArrowUpRight, Building2, CheckCircle2, Clock, Pencil, Plus, Search } from 'lucide-react'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import { getAgreement } from '../crm/service'
import { formatDateIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'
import type { Agreement, Award, Quotation, UUID, Vendor, VendorSlot } from '../../types/domain'
import {
  createSlot,
  createVendor,
  listAllQuotes,
  listAwards,
  listSlots,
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
  if (cat === 'dj') return 'DJ'
  return cat.charAt(0).toUpperCase() + cat.slice(1).replace(/_/g, ' ')
}

export default function VendorsPage() {
  const { weddingId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [vendors, setVendors] = useState<Vendor[]>([])
  const [vendorStats, setVendorStats] = useState<Map<UUID, VendorDirectoryStats>>(new Map())
  const [slots, setSlots] = useState<VendorSlot[]>([])
  const [quotes, setQuotes] = useState<Quotation[]>([])
  const [awards, setAwards] = useState<Award[]>([])
  const [agreement, setAgreement] = useState<Agreement | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Slot creation form
  const [slotFormOpen, setSlotFormOpen] = useState(false)
  const [slotLabel, setSlotLabel] = useState('')
  const [slotCategory, setSlotCategory] = useState<string>('catering')
  const [slotGuestCount, setSlotGuestCount] = useState('')
  const [slotBusy, setSlotBusy] = useState(false)
  const [slotError, setSlotError] = useState('')

  // Vendor directory filters & add/edit form
  const [dirSearch, setDirSearch] = useState('')
  const [dirCategory, setDirCategory] = useState('all')
  const [vendorFormOpen, setVendorFormOpen] = useState(false)
  const [editingVendorId, setEditingVendorId] = useState<UUID | null>(null)
  const [vName, setVName] = useState('')
  const [vCategory, setVCategory] = useState<string>('catering')
  const [vContact, setVContact] = useState('')
  const [vPhone, setVPhone] = useState('')
  const [vEmail, setVEmail] = useState('')
  const [vendorBusy, setVendorBusy] = useState(false)
  const [vendorError, setVendorError] = useState('')
  const [vendorSuccess, setVendorSuccess] = useState('')

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [vendorRows, statsMap, slotRows, quoteRows, awardRows, agrRow] = await Promise.all([
        listVendors(),
        listVendorDirectoryStats(),
        listSlots(weddingId),
        listAllQuotes(weddingId),
        listAwards(weddingId),
        getAgreement(weddingId),
      ])
      setVendors(vendorRows)
      setVendorStats(statsMap)
      setSlots(slotRows)
      setQuotes(quoteRows)
      setAwards(awardRows)
      setAgreement(agrRow)
      if (!slotGuestCount && outlet?.wedding.guest_count) {
        setSlotGuestCount(String(outlet.wedding.guest_count))
      }
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load vendor workspace.')
    } finally {
      setLoading(false)
    }
  }, [weddingId, outlet?.wedding.guest_count, slotGuestCount])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])
  const awardBySlot = useMemo(() => new Map(awards.map((a) => [a.slot_id, a])), [awards])
  const quoteById = useMemo(() => new Map(quotes.map((q) => [q.id, q])), [quotes])

  const quotesBySlot = useMemo(() => {
    const map = new Map<UUID, Quotation[]>()
    for (const q of quotes) {
      const arr = map.get(q.slot_id) ?? []
      arr.push(q)
      map.set(q.slot_id, arr)
    }
    return map
  }, [quotes])

  const totalAgreedPaise = useMemo(
    () => awards.reduce((sum, award) => sum + award.agreed_paise, 0),
    [awards],
  )

  const filteredVendors = useMemo(() => {
    const q = dirSearch.trim().toLowerCase()
    return vendors.filter((v) => {
      if (dirCategory !== 'all' && v.category !== dirCategory) return false
      if (!q) return true
      return (
        v.name.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        (v.contact_name ?? '').toLowerCase().includes(q) ||
        (v.phone ?? '').toLowerCase().includes(q) ||
        (v.email ?? '').toLowerCase().includes(q)
      )
    })
  }, [vendors, dirSearch, dirCategory])

  function startNewVendor() {
    setEditingVendorId(null)
    setVName('')
    setVCategory('catering')
    setVContact('')
    setVPhone('')
    setVEmail('')
    setVendorError('')
    setVendorSuccess('')
    setVendorFormOpen(true)
  }

  function startEditVendor(v: Vendor) {
    setEditingVendorId(v.id)
    setVName(v.name)
    setVCategory(v.category)
    setVContact(v.contact_name ?? '')
    setVPhone(v.phone ?? '')
    setVEmail(v.email ?? '')
    setVendorError('')
    setVendorSuccess('')
    setVendorFormOpen(true)
  }

  async function handleCreateSlot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId) return
    setSlotError('')
    try {
      const parsedGuests = slotGuestCount.trim() ? Number(slotGuestCount) : null
      if (parsedGuests !== null && (!Number.isSafeInteger(parsedGuests) || parsedGuests <= 0)) {
        throw new AppError('VALIDATION', 'Guest count must be a positive whole number.')
      }
      setSlotBusy(true)
      await createSlot(weddingId, {
        label: slotLabel.trim(),
        category: slotCategory,
        guest_count: parsedGuests,
      })
      setSlotLabel('')
      setSlotFormOpen(false)
      await loadAll()
    } catch (err) {
      setSlotError(err instanceof AppError ? err.message : 'Unable to add vendor slot.')
    } finally {
      setSlotBusy(false)
    }
  }

  async function handleSaveVendor(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setVendorError('')
    setVendorSuccess('')
    try {
      setVendorBusy(true)
      if (editingVendorId) {
        await updateVendor(editingVendorId, {
          name: vName,
          category: vCategory,
          contact_name: vContact || null,
          phone: vPhone || null,
          email: vEmail || null,
        })
        setVendorSuccess(`Updated ${vName.trim()}.`)
      } else {
        await createVendor({
          name: vName,
          category: vCategory,
          contact_name: vContact || null,
          phone: vPhone || null,
          email: vEmail || null,
        })
        setVendorSuccess(`Added ${vName.trim()} to directory.`)
      }
      setVendorFormOpen(false)
      setEditingVendorId(null)
      await loadAll()
    } catch (err) {
      setVendorError(err instanceof AppError ? err.message : 'Unable to save vendor.')
    } finally {
      setVendorBusy(false)
    }
  }

  if (loading) {
    return (
      <section className="card">
        <p>Loading vendor sourcing & directory…</p>
      </section>
    )
  }

  if (loadError) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError}</p>
        <button type="button" onClick={() => { setLoading(true); void loadAll() }}>
          Retry
        </button>
      </section>
    )
  }

  const receivedTotal = quotes.filter((q) => q.status === 'received').length
  const agreementSigned = Boolean(agreement?.signed_at)

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Vendor sourcing & directory</h1>
          <p className="text-sm opacity-75">
            Manage wedding service slots, collect and compare quotes, and lock winning awards.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSlotFormOpen((v) => !v)}>
            <span className="inline-flex items-center gap-1.5">
              <Plus size={16} /> {slotFormOpen ? 'Close slot form' : 'Add wedding slot'}
            </span>
          </button>
          <button type="button" onClick={startNewVendor}>
            <span className="inline-flex items-center gap-1.5">
              <Building2 size={16} /> Add directory vendor
            </span>
          </button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <div className="text-xs uppercase tracking-wide opacity-70">Service slots</div>
          <div className="mt-1 text-2xl font-semibold">{slots.length}</div>
          <p className="text-xs opacity-75">{awards.length} awarded · {Math.max(0, slots.length - awards.length)} open</p>
        </div>
        <div className="card">
          <div className="text-xs uppercase tracking-wide opacity-70">Quotations</div>
          <div className="mt-1 text-2xl font-semibold">{quotes.length}</div>
          <p className="text-xs opacity-75">{receivedTotal} received awaiting selection</p>
        </div>
        <div className="card">
          <div className="text-xs uppercase tracking-wide opacity-70">Agreed vendor baseline</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{formatINR(totalAgreedPaise)}</div>
          <p className="text-xs opacity-75">Synced to Finance reconciliation</p>
        </div>
        <div className="card">
          <div className="text-xs uppercase tracking-wide opacity-70">Agency directory</div>
          <div className="mt-1 text-2xl font-semibold">{vendors.length}</div>
          <p className="text-xs opacity-75">Verified across categories</p>
        </div>
      </div>

      {!agreementSigned && (
        <div role="status" className="card border-amber-600/30 bg-amber-50/70 text-sm">
          Client agreement is not signed yet. You can create vendor slots and collect quotations now; selecting a
          winning vendor unlocks once the <Link to={`/weddings/${weddingId}/agreement`}>client agreement</Link> is signed.
        </div>
      )}

      {slotFormOpen && (
        <form className="card grid gap-4 sm:grid-cols-3" onSubmit={handleCreateSlot}>
          <h2 className="col-span-full">Add wedding vendor requirement</h2>

          <label>
            Slot label *
            <input
              required
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              placeholder="e.g. Catering, Mehendi Decor, DJ"
            />
          </label>

          <label>
            Category *
            <select value={slotCategory} onChange={(e) => setSlotCategory(e.target.value)}>
              {VENDOR_CATEGORIES.map((c) => (
                <option key={c} value={c}>{categoryLabel(c)}</option>
              ))}
            </select>
          </label>

          <label>
            Guest count (optional)
            <input
              type="number"
              min={1}
              step={1}
              value={slotGuestCount}
              onChange={(e) => setSlotGuestCount(e.target.value)}
              placeholder="e.g. 400"
            />
          </label>

          {slotError && <p role="alert" className="col-span-full text-sm text-red-700">{slotError}</p>}

          <div className="col-span-full flex gap-3">
            <button type="submit" disabled={slotBusy}>
              {slotBusy ? 'Creating slot…' : 'Create slot'}
            </button>
          </div>
        </form>
      )}

      {/* Wedding Slots Section */}
      <div className="space-y-3">
        <h2>Wedding vendor slots</h2>
        {slots.length === 0 ? (
          <div className="card space-y-2">
            <p className="text-sm">No vendor slots created for this wedding yet.</p>
            <button type="button" onClick={() => setSlotFormOpen(true)}>Create first vendor slot</button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {slots.map((slot) => {
              const award = awardBySlot.get(slot.id)
              const slotQuotes = quotesBySlot.get(slot.id) ?? []
              const receivedQuotes = slotQuotes.filter((q) => q.status === 'received' && q.total_paise)
              const requestedCount = slotQuotes.filter((q) => q.status === 'requested').length
              const winningQuote = award ? quoteById.get(award.quote_id) : undefined
              const winnerVendor = winningQuote ? vendorById.get(winningQuote.vendor_id) : undefined
              const lowestReceived = receivedQuotes.length
                ? Math.min(...receivedQuotes.map((q) => q.total_paise ?? Infinity))
                : null

              return (
                <article key={slot.id} className="card flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded bg-stone-200/80 px-2 py-0.5 font-medium uppercase tracking-wide">
                        {categoryLabel(slot.category)}
                      </span>
                      {award ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-900">
                          <CheckCircle2 size={13} /> Awarded
                        </span>
                      ) : receivedQuotes.length > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-2 py-0.5 font-medium text-sky-900">
                          <Clock size={13} /> {receivedQuotes.length} received
                        </span>
                      ) : (
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-stone-700">
                          {requestedCount > 0 ? `${requestedCount} requested` : 'No quotes yet'}
                        </span>
                      )}
                    </div>

                    <h3>{slot.label}</h3>
                    {slot.guest_count && (
                      <p className="text-xs opacity-75">Target headcount: {slot.guest_count} guests</p>
                    )}

                    {award ? (
                      <div className="rounded border border-emerald-700/20 bg-emerald-50/60 p-3 text-sm space-y-1">
                        <div className="font-semibold">{winnerVendor?.name ?? 'Selected vendor'}</div>
                        <div className="tabular-nums">Agreed: <strong>{formatINR(award.agreed_paise)}</strong></div>
                        <div className="text-xs opacity-75">Payment due: {formatDateIST(award.payment_due_on)}</div>
                      </div>
                    ) : (
                      <div className="text-sm opacity-85 space-y-1">
                        <p>{slotQuotes.length} quotation{slotQuotes.length === 1 ? '' : 's'} tracked</p>
                        {lowestReceived !== null && (
                          <p className="tabular-nums">Lowest received: <strong>{formatINR(lowestReceived)}</strong></p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
                    <Link className="inline-flex items-center gap-1 font-medium" to={slot.id}>
                      {award ? 'View award & quotes' : 'Compare & record quotes'} <ArrowUpRight size={15} />
                    </Link>
                    {award && (
                      <Link className="text-xs" to={`/weddings/${weddingId}/live`}>
                        Live arrivals →
                      </Link>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Vendor Add / Edit Form */}
      {vendorFormOpen && (
        <form className="card grid gap-4 sm:grid-cols-2" onSubmit={handleSaveVendor}>
          <div className="col-span-full flex items-center justify-between gap-2">
            <h2>{editingVendorId ? 'Edit directory vendor' : 'Add directory vendor'}</h2>
            <button type="button" onClick={() => setVendorFormOpen(false)}>Cancel</button>
          </div>

          <label>
            Vendor business name *
            <input
              required
              value={vName}
              onChange={(e) => setVName(e.target.value)}
              placeholder="e.g. Royal Caterers"
            />
          </label>

          <label>
            Category *
            <select value={vCategory} onChange={(e) => setVCategory(e.target.value)}>
              {VENDOR_CATEGORIES.map((c) => (
                <option key={c} value={c}>{categoryLabel(c)}</option>
              ))}
            </select>
          </label>

          <label>
            Primary contact name
            <input
              value={vContact}
              onChange={(e) => setVContact(e.target.value)}
              placeholder="Point of contact"
            />
          </label>

          <label>
            Phone
            <input
              value={vPhone}
              onChange={(e) => setVPhone(e.target.value)}
              placeholder="e.g. +91 98..."
            />
          </label>

          <label className="sm:col-span-2">
            Email
            <input
              type="email"
              value={vEmail}
              onChange={(e) => setVEmail(e.target.value)}
              placeholder="bookings@vendor.example"
            />
          </label>

          {vendorError && <p role="alert" className="col-span-full text-sm text-red-700">{vendorError}</p>}

          <div className="col-span-full flex gap-3">
            <button type="submit" disabled={vendorBusy}>
              {vendorBusy ? 'Saving…' : editingVendorId ? 'Save vendor changes' : 'Create vendor'}
            </button>
          </div>
        </form>
      )}

      {vendorSuccess && (
        <p role="status" className="text-sm text-emerald-800">{vendorSuccess}</p>
      )}

      {/* Agency Vendor Directory */}
      <div className="card space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2>Agency vendor directory</h2>
            <p className="text-xs opacity-75">
              Shared vendor roster across weddings with recorded award, punctuality, and incident metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label>
              <span className="inline-flex items-center gap-1"><Search size={13} /> Search directory</span>
              <input
                type="search"
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                placeholder="Name, contact, phone…"
              />
            </label>
            <label>
              Category
              <select value={dirCategory} onChange={(e) => setDirCategory(e.target.value)}>
                <option value="all">All categories</option>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Vendor</th>
                <th>Category</th>
                <th>Contact</th>
                <th>Awards</th>
                <th>On-time rate</th>
                <th>Incidents</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredVendors.map((vendor) => {
                const stats = vendorStats.get(vendor.id)
                return (
                  <tr key={vendor.id}>
                    <td>
                      <div className="font-medium">{vendor.name}</div>
                    </td>
                    <td>
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-xs">
                        {categoryLabel(vendor.category)}
                      </span>
                    </td>
                    <td className="text-sm">
                      <div>{vendor.contact_name || '—'}</div>
                      <div className="text-xs opacity-75">
                        {[vendor.phone, vendor.email].filter(Boolean).join(' · ') || 'No contact info'}
                      </div>
                    </td>
                    <td className="tabular-nums text-sm">{stats?.awardedCount ?? 0}</td>
                    <td className="tabular-nums text-sm">
                      {stats && stats.onTimePct !== null ? (
                        <span className={stats.onTimePct >= 80 ? 'text-emerald-800 font-medium' : 'text-amber-800 font-medium'}>
                          {stats.onTimePct}% ({stats.onTimeCount}/{stats.onTimeCount + stats.lateCount})
                        </span>
                      ) : (
                        <span className="opacity-65">No tracked arrivals</span>
                      )}
                    </td>
                    <td className="tabular-nums text-sm">
                      {stats?.incidentCount ? (
                        <span className="font-medium text-amber-800">{stats.incidentCount}</span>
                      ) : (
                        '0'
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs"
                        onClick={() => startEditVendor(vendor)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {filteredVendors.length === 0 && (
            <p className="py-4 text-sm opacity-75">No vendors match your search or category filter.</p>
          )}
        </div>
      </div>
    </section>
  )
}
