import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { ArrowUpRight, Building2, CheckCircle2, Clock, Pencil, Plus, Search, Store } from 'lucide-react'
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
  Select,
  StatCard,
} from '../../components/ui'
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

  const [slotFormOpen, setSlotFormOpen] = useState(false)
  const [slotLabel, setSlotLabel] = useState('')
  const [slotCategory, setSlotCategory] = useState<string>('catering')
  const [slotGuestCount, setSlotGuestCount] = useState('')
  const [slotBusy, setSlotBusy] = useState(false)
  const [slotError, setSlotError] = useState('')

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

  if (loading) return <LoadingSkeleton rows={5} label="Loading vendor sourcing" />
  if (loadError) {
    return (
      <ErrorState
        message={loadError}
        onRetry={() => {
          setLoading(true)
          void loadAll()
        }}
      />
    )
  }

  const receivedTotal = quotes.filter((q) => q.status === 'received').length
  const agreementSigned = Boolean(agreement?.signed_at)

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#29211C]">
            Vendor Sourcing &amp; Directory
          </h2>
          <p className="text-sm text-[#615349]">
            Manage wedding service slots, compare vendor quotations, and award winning contracts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setSlotFormOpen((v) => !v)}>
            <Plus size={16} /> {slotFormOpen ? 'Close slot form' : 'Add wedding slot'}
          </Button>
          <Button variant="lavender" onClick={startNewVendor}>
            <Building2 size={16} /> Add directory vendor
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Service Slots"
          value={slots.length}
          pill={`${awards.length} awarded`}
          subtext={`${Math.max(0, slots.length - awards.length)} open for comparison`}
          icon={<Store size={19} />}
        />
        <StatCard
          label="Quotations"
          value={quotes.length}
          subtext={`${receivedTotal} received awaiting selection`}
        />
        <StatCard
          label="Agreed Vendor Baseline"
          value={formatINR(totalAgreedPaise)}
          subtext="Synced to Finance reconciliation"
        />
        <StatCard
          label="Agency Directory"
          value={vendors.length}
          subtext="Shared across all weddings"
        />
      </div>

      {!agreementSigned && (
        <AlertBanner tone="warning">
          Client agreement is not signed yet. You can create vendor slots and collect quotations now; selecting a
          winning vendor unlocks once the{' '}
          <Link to={`/weddings/${weddingId}/agreement`} className="font-semibold text-[#6F4E37] underline">
            client agreement
          </Link>{' '}
          is signed.
        </AlertBanner>
      )}

      {slotFormOpen && (
        <Card>
          <form className="grid gap-4 sm:grid-cols-3" onSubmit={handleCreateSlot}>
            <h3 className="col-span-full font-editorial text-lg font-semibold">
              Add wedding vendor requirement
            </h3>

            <Field label="Slot label *">
              <Input
                required
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
                placeholder="e.g. Catering, Mehendi Decor, DJ"
              />
            </Field>

            <Field label="Category *">
              <Select value={slotCategory} onChange={(e) => setSlotCategory(e.target.value)}>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </Field>

            <Field label="Guest count (optional)">
              <Input
                type="number"
                min={1}
                step={1}
                value={slotGuestCount}
                onChange={(e) => setSlotGuestCount(e.target.value)}
                placeholder="e.g. 400"
              />
            </Field>

            {slotError && (
              <div className="col-span-full">
                <AlertBanner tone="danger">{slotError}</AlertBanner>
              </div>
            )}

            <div className="col-span-full">
              <Button type="submit" disabled={slotBusy}>
                {slotBusy ? 'Creating slot…' : 'Create slot'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Wedding Slots Section */}
      <div className="space-y-3">
        <h3 className="font-editorial text-xl font-semibold text-[#29211C]">Wedding Vendor Slots</h3>
        {slots.length === 0 ? (
          <EmptyState
            icon={<Store size={20} />}
            title="No vendor slots created for this wedding yet"
            description="Create a service slot (e.g. Catering, Decoration, DJ) to request and compare quotes."
            action={<Button onClick={() => setSlotFormOpen(true)}>Create first vendor slot</Button>}
          />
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
                <Card key={slot.id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="neutral">{categoryLabel(slot.category)}</Badge>
                      {award ? (
                        <Badge tone="mocha">
                          <CheckCircle2 size={12} /> Awarded
                        </Badge>
                      ) : receivedQuotes.length > 0 ? (
                        <Badge tone="lavender">
                          <Clock size={12} /> {receivedQuotes.length} received
                        </Badge>
                      ) : (
                        <Badge tone="neutral">
                          {requestedCount > 0 ? `${requestedCount} requested` : 'No quotes yet'}
                        </Badge>
                      )}
                    </div>

                    <div>
                      <h4 className="font-editorial text-lg font-semibold text-[#29211C]">{slot.label}</h4>
                      {slot.guest_count && (
                        <p className="text-xs text-[#615349]">Target headcount: {slot.guest_count} guests</p>
                      )}
                    </div>

                    {award ? (
                      <div className="rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] p-3 text-sm space-y-1">
                        <div className="font-semibold text-[#29211C]">
                          {winnerVendor?.name ?? 'Selected vendor'}
                        </div>
                        <div className="tabular-nums text-[#29211C]">
                          Agreed: <strong>{formatINR(award.agreed_paise)}</strong>
                        </div>
                        <div className="text-xs text-[#615349]">
                          Payment due: {formatDateIST(award.payment_due_on)}
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-[#615349] space-y-1">
                        <p>{slotQuotes.length} quotation{slotQuotes.length === 1 ? '' : 's'} tracked</p>
                        {lowestReceived !== null && (
                          <p className="tabular-nums text-[#29211C]">
                            Lowest received: <strong>{formatINR(lowestReceived)}</strong>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E4E2] pt-3 text-xs font-semibold">
                    <Link className="inline-flex items-center gap-1 text-[#6F4E37] no-underline hover:underline" to={slot.id}>
                      {award ? 'View award & quotes' : 'Compare & record quotes'} <ArrowUpRight size={14} />
                    </Link>
                    {award && (
                      <Link className="text-[#615349] no-underline hover:text-[#6F4E37] hover:underline" to={`/weddings/${weddingId}/live`}>
                        Live arrivals →
                      </Link>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {vendorFormOpen && (
        <Card>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSaveVendor}>
            <div className="col-span-full flex items-center justify-between gap-2">
              <h3 className="font-editorial text-lg font-semibold">
                {editingVendorId ? 'Edit directory vendor' : 'Add directory vendor'}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setVendorFormOpen(false)}>
                Cancel
              </Button>
            </div>

            <Field label="Vendor business name *">
              <Input
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="e.g. Royal Caterers"
              />
            </Field>

            <Field label="Category *">
              <Select value={vCategory} onChange={(e) => setVCategory(e.target.value)}>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </Field>

            <Field label="Primary contact name">
              <Input value={vContact} onChange={(e) => setVContact(e.target.value)} placeholder="Point of contact" />
            </Field>

            <Field label="Phone">
              <Input value={vPhone} onChange={(e) => setVPhone(e.target.value)} placeholder="+91 98..." />
            </Field>

            <Field label="Email" className="sm:col-span-2">
              <Input type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} placeholder="bookings@vendor.example" />
            </Field>

            {vendorError && (
              <div className="col-span-full">
                <AlertBanner tone="danger">{vendorError}</AlertBanner>
              </div>
            )}

            <div className="col-span-full">
              <Button type="submit" disabled={vendorBusy}>
                {vendorBusy ? 'Saving…' : editingVendorId ? 'Save vendor changes' : 'Create vendor'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {vendorSuccess && <AlertBanner tone="success">{vendorSuccess}</AlertBanner>}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <CardHeader
            title="Agency Vendor Directory"
            subtitle="Shared vendor roster with recorded award, punctuality, and incident metrics"
          />
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search directory">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[#615349]" />
                <Input
                  type="search"
                  className="pl-8"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Name, contact, phone…"
                />
              </div>
            </Field>
            <Field label="Category">
              <Select value={dirCategory} onChange={(e) => setDirCategory(e.target.value)}>
                <option value="all">All categories</option>
                {VENDOR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>

        {filteredVendors.length === 0 ? (
          <EmptyState
            title="No vendors match your filters"
            description="Adjust your search or category filter, or add a new vendor to the directory."
          />
        ) : (
          <DataTable headers={['Vendor', 'Category', 'Contact', 'Awards', 'On-time Rate', 'Incidents', 'Action']}>
            {filteredVendors.map((vendor) => {
              const stats = vendorStats.get(vendor.id)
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
                  <td className="px-4 py-3 tabular-nums">{stats?.awardedCount ?? 0}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {stats && stats.onTimePct !== null ? (
                      <span className={stats.onTimePct >= 80 ? 'font-semibold text-[#29211C]' : 'font-semibold text-[#7A4B16]'}>
                        {stats.onTimePct}% ({stats.onTimeCount}/{stats.onTimeCount + stats.lateCount})
                      </span>
                    ) : (
                      <span className="text-xs text-[#615349]">No tracked arrivals</span>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    {stats?.incidentCount ? (
                      <Badge tone="warning">{stats.incidentCount}</Badge>
                    ) : (
                      '0'
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Button variant="secondary" size="sm" onClick={() => startEditVendor(vendor)}>
                      <Pencil size={13} /> Edit
                    </Button>
                  </td>
                </tr>
              )
            })}
          </DataTable>
        )}
      </Card>
    </section>
  )
}
