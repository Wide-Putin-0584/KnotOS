import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, CalendarHeart, MapPin, Plus, Search, Users } from 'lucide-react'
import { useAuth } from '../../app/AuthProvider'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  PageHeader,
  Select,
  statusTone,
  Textarea,
} from '../../components/ui'
import { formatDateIST, formatDateTimeIST, fromDatetimeLocalIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR, parseRupeesToPaise } from '../../lib/money'
import type { EnquiryInput, Package, Staff, Wedding, WeddingStatus } from '../../types/domain'
import { createEnquiry, listStaff, listWeddings } from './service'

const STATUS_OPTIONS: Array<'all' | WeddingStatus> = [
  'all',
  'enquiry',
  'consultation',
  'proposal',
  'confirmed',
  'completed',
]

const SOURCE_OPTIONS: Array<{ value: EnquiryInput['source']; label: string }> = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'call', label: 'Phone call' },
  { value: 'referral', label: 'Referral' },
  { value: 'other', label: 'Other' },
]

export default function WeddingsPage() {
  const { staff } = useAuth()
  const navigate = useNavigate()

  const [weddings, setWeddings] = useState<Wedding[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | WeddingStatus>('all')
  const [formOpen, setFormOpen] = useState(false)

  const [coupleName, setCoupleName] = useState('')
  const [contactName, setContactName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [source, setSource] = useState<EnquiryInput['source']>('instagram')
  const [pkg, setPkg] = useState<Package>('full_service')
  const [city, setCity] = useState('Jaipur')
  const [venue, setVenue] = useState('')
  const [theme, setTheme] = useState('')
  const [guestCount, setGuestCount] = useState('400')
  const [budgetInr, setBudgetInr] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [consultationLocal, setConsultationLocal] = useState('')
  const [plannerId, setPlannerId] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const loadData = useCallback(async () => {
    try {
      setLoadError('')
      const [weddingRows, staffRows] = await Promise.all([listWeddings(), listStaff()])
      setWeddings(weddingRows)
      setStaffList(staffRows)
      setPlannerId((prev) => prev || staff?.id || staffRows[0]?.id || '')
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load weddings.')
    } finally {
      setLoading(false)
    }
  }, [staff?.id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const staffById = useMemo(
    () => new Map(staffList.map((member) => [member.id, member.display_name])),
    [staffList],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return weddings.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false
      if (!q) return true
      return (
        w.couple_name.toLowerCase().includes(q) ||
        w.city.toLowerCase().includes(q) ||
        w.contact_name.toLowerCase().includes(q) ||
        (w.venue ?? '').toLowerCase().includes(q)
      )
    })
  }, [weddings, search, statusFilter])

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setFormError('')
    try {
      const parsedGuests = Number(guestCount)
      if (!Number.isSafeInteger(parsedGuests) || parsedGuests <= 0) {
        throw new AppError('VALIDATION', 'Guest count must be a positive whole number.')
      }
      const budgetPaise = parseRupeesToPaise(budgetInr)
      if (budgetPaise <= 0) {
        throw new AppError('VALIDATION', 'Estimated budget must be greater than ₹0.')
      }
      if (!startDate || !endDate || endDate < startDate) {
        throw new AppError('VALIDATION', 'End date must be on or after start date.')
      }
      if (!plannerId) {
        throw new AppError('VALIDATION', 'Assign a planner to this enquiry.')
      }

      setSaving(true)
      const created = await createEnquiry({
        couple_name: coupleName.trim(),
        contact_name: contactName.trim(),
        phone: phone.trim(),
        email: email.trim() || null,
        source,
        package: pkg,
        city: city.trim(),
        venue: venue.trim() || null,
        theme: theme.trim(),
        guest_count: parsedGuests,
        budget_paise: budgetPaise,
        start_date: startDate,
        end_date: endDate,
        consultation_at: consultationLocal ? fromDatetimeLocalIST(consultationLocal) : null,
        notes: notes.trim(),
        planner_id: plannerId,
      })
      navigate(`/weddings/${created.id}`)
    } catch (err) {
      setFormError(err instanceof AppError ? err.message : 'Unable to create enquiry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Wedding Portfolio"
        title="My Weddings"
        subtitle="Manage client enquiries, consultations, digital agreements, and confirmed celebrations."
        action={
          <Button onClick={() => setFormOpen((open) => !open)}>
            {formOpen ? 'Close form' : <><Plus size={16} /> New enquiry</>}
          </Button>
        }
      />

      {formOpen && (
        <Card>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleCreate}>
            <h2 className="col-span-full font-editorial text-xl font-semibold">New client enquiry</h2>

            <Field label="Couple names *">
              <Input
                required
                value={coupleName}
                onChange={(e) => setCoupleName(e.target.value)}
                placeholder="e.g. Ananya & Kabir"
              />
            </Field>

            <Field label="Primary contact name *">
              <Input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
              />
            </Field>

            <Field label="Phone *">
              <Input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
              />
            </Field>

            <Field label="Email">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@example.test"
              />
            </Field>

            <Field label="Lead source *">
              <Select value={source} onChange={(e) => setSource(e.target.value as EnquiryInput['source'])}>
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </Field>

            <Field label="Service package *">
              <Select value={pkg} onChange={(e) => setPkg(e.target.value as Package)}>
                <option value="full_service">Full service</option>
                <option value="day_of">Day-of coordination</option>
              </Select>
            </Field>

            <Field label="City *">
              <Input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Jaipur or Udaipur"
              />
            </Field>

            <Field label="Venue">
              <Input
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Optional preferred venue"
              />
            </Field>

            <Field label="Theme / aesthetic *">
              <Input
                required
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                placeholder="e.g. Royal heritage"
              />
            </Field>

            <Field label="Estimated guest count *">
              <Input
                required
                type="number"
                min={1}
                step={1}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
              />
            </Field>

            <Field label="Estimated budget (₹ INR) *">
              <Input
                required
                value={budgetInr}
                onChange={(e) => setBudgetInr(e.target.value)}
                placeholder="e.g. 26000000"
              />
            </Field>

            <Field label="Assigned planner *">
              <Select required value={plannerId} onChange={(e) => setPlannerId(e.target.value)}>
                {!staffList.length && <option value="">No staff available</option>}
                {staffList.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.display_name} ({member.role})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Start date (IST) *">
              <Input
                required
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value
                  setStartDate(next)
                  if (!endDate || endDate < next) {
                    setEndDate(next)
                  }
                }}
              />
            </Field>

            <Field label="End date (IST) *">
              <Input
                required
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>

            <Field label="Consultation date & time (IST)">
              <Input
                type="datetime-local"
                value={consultationLocal}
                onChange={(e) => setConsultationLocal(e.target.value)}
              />
            </Field>

            <Field label="Enquiry notes" className="sm:col-span-2">
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Initial brief, family priorities, venue preferences…"
              />
            </Field>

            {formError && (
              <div className="col-span-full">
                <AlertBanner tone="danger">{formError}</AlertBanner>
              </div>
            )}

            <div className="col-span-full flex gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Creating enquiry…' : 'Create enquiry'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="flex flex-wrap items-end gap-4 p-4">
        <Field label="Search weddings" className="min-w-[220px] flex-1">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-3 text-[#615349]" />
            <Input
              type="search"
              className="pl-8"
              placeholder="Couple, city, venue, or contact"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </Field>

        <Field label="Pipeline stage" className="w-full sm:w-48">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | WeddingStatus)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'all' ? 'All stages' : opt.charAt(0).toUpperCase() + opt.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
      </Card>

      {loading && <LoadingSkeleton rows={4} label="Loading weddings" />}

      {loadError && (
        <ErrorState
          message={loadError}
          onRetry={() => {
            setLoading(true)
            void loadData()
          }}
        />
      )}

      {!loading && !loadError && (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((w) => (
            <Link
              className="group flex flex-col justify-between gap-4 rounded-2xl border border-[#E5E4E2] bg-white p-5 no-underline shadow-[0_2px_12px_rgba(41,33,28,0.04)] transition hover:border-[#6F4E37]/45 hover:shadow-md"
              key={w.id}
              to={`/weddings/${w.id}`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={statusTone(w.status)}>{w.status}</Badge>
                  <Badge tone="neutral">
                    {w.package === 'full_service' ? 'Full service' : 'Day-of'}
                  </Badge>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <img
                      src="/assets/wedding-table-photo.jpg"
                      alt={w.couple_name}
                      className="h-14 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <div>
                      <h2 className="font-editorial text-xl font-semibold text-[#29211C] group-hover:text-[#6F4E37]">
                        {w.couple_name}
                      </h2>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#615349]">
                        <MapPin size={12} className="text-[#6F4E37]" />
                        {w.city}{w.venue ? ` · ${w.venue}` : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight size={18} className="shrink-0 text-[#6F4E37]" />
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#615349]">
                  <span className="inline-flex items-center gap-1">
                    <CalendarHeart size={13} className="text-[#6F4E37]" />
                    {formatDateIST(w.start_date)} – {formatDateIST(w.end_date)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users size={13} className="text-[#6F4E37]" />
                    {w.guest_count} guests
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E4E2] pt-3 text-xs text-[#615349]">
                <span>
                  Budget: <strong className="text-sm text-[#29211C] tabular-nums">{formatINR(w.budget_paise)}</strong>
                </span>
                <span>
                  Planner: {staffById.get(w.planner_id) ?? 'Assigned staff'}
                </span>
              </div>
              {w.consultation_at && (
                <p className="text-[11px] text-[#615349]">
                  Consultation: {formatDateTimeIST(w.consultation_at)}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}

      {!loading && !loadError && filtered.length === 0 && (
        <EmptyState
          icon={<CalendarHeart size={20} />}
          title="No weddings match the current filter"
          description="Try clearing the search query or stage filter, or create a new client enquiry."
        />
      )}
    </div>
  )
}
