import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Plus } from 'lucide-react'
import { useAuth } from '../../app/AuthProvider'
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
      const dateInputs = e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="date"]')
      const submittedStartDate = dateInputs[0]?.value || startDate
      const submittedEndDate = dateInputs[1]?.value || endDate
      const parsedGuests = Number(guestCount)
      if (!Number.isSafeInteger(parsedGuests) || parsedGuests <= 0) {
        throw new AppError('VALIDATION', 'Guest count must be a positive whole number.')
      }
      const budgetPaise = parseRupeesToPaise(budgetInr)
      if (budgetPaise <= 0) {
        throw new AppError('VALIDATION', 'Estimated budget must be greater than ₹0.')
      }
      if (!submittedStartDate || !submittedEndDate || submittedEndDate < submittedStartDate) {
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
        start_date: submittedStartDate,
        end_date: submittedEndDate,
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
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Wedding studio</h1>
          <p className="text-sm opacity-75">
            Client enquiries, consultations, agreements, and confirmed celebrations.
          </p>
        </div>
        <button type="button" onClick={() => setFormOpen((open) => !open)}>
          {formOpen ? 'Close form' : <span className="inline-flex items-center gap-2"><Plus size={16} /> New enquiry</span>}
        </button>
      </header>

      {formOpen && (
        <form className="card grid gap-4 sm:grid-cols-2" onSubmit={handleCreate}>
          <h2 className="col-span-full">New client enquiry</h2>

          <label>
            Couple names *
            <input
              required
              value={coupleName}
              onChange={(e) => setCoupleName(e.target.value)}
              placeholder="e.g. Ananya & Kabir"
            />
          </label>

          <label>
            Primary contact name *
            <input
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="e.g. Ananya Sharma"
            />
          </label>

          <label>
            Phone *
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9876543210"
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.test"
            />
          </label>

          <label>
            Lead source *
            <select value={source} onChange={(e) => setSource(e.target.value as EnquiryInput['source'])}>
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label>
            Service package *
            <select value={pkg} onChange={(e) => setPkg(e.target.value as Package)}>
              <option value="full_service">Full service</option>
              <option value="day_of">Day-of coordination</option>
            </select>
          </label>

          <label>
            City *
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Jaipur or Udaipur"
            />
          </label>

          <label>
            Venue
            <input
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Optional preferred venue"
            />
          </label>

          <label>
            Theme / aesthetic *
            <input
              required
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              placeholder="e.g. Royal heritage"
            />
          </label>

          <label>
            Estimated guest count *
            <input
              required
              type="number"
              min={1}
              step={1}
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
            />
          </label>

          <label>
            Estimated budget (₹ INR) *
            <input
              required
              value={budgetInr}
              onChange={(e) => setBudgetInr(e.target.value)}
              placeholder="e.g. 26000000"
            />
          </label>

          <label>
            Assigned planner *
            <select required value={plannerId} onChange={(e) => setPlannerId(e.target.value)}>
              {!staffList.length && <option value="">No staff available</option>}
              {staffList.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.display_name} ({member.role})
                </option>
              ))}
            </select>
          </label>

          <label>
            Start date (IST) *
            <input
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
          </label>

          <label>
            End date (IST) *
            <input
              required
              type="date"
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>

          <label>
            Consultation date & time (IST)
            <input
              type="datetime-local"
              value={consultationLocal}
              onChange={(e) => setConsultationLocal(e.target.value)}
            />
          </label>

          <label className="sm:col-span-2">
            Enquiry notes
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Initial brief, family priorities, venue preferences…"
            />
          </label>

          {formError && (
            <p role="alert" className="col-span-full text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="col-span-full flex gap-3">
            <button type="submit" disabled={saving}>
              {saving ? 'Creating enquiry…' : 'Create enquiry'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex-1 min-w-[220px]">
          Search weddings
          <input
            type="search"
            placeholder="Couple, city, venue, or contact"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        <label>
          Stage
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | WeddingStatus)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'all' ? 'All stages' : opt.charAt(0).toUpperCase() + opt.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && (
        <div className="card">
          <p>Loading weddings…</p>
        </div>
      )}

      {loadError && (
        <div className="card space-y-3">
          <p role="alert" className="text-red-700">{loadError}</p>
          <button type="button" onClick={() => { setLoading(true); void loadData() }}>
            Retry
          </button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((w) => (
            <Link className="card block no-underline" key={w.id} to={`/weddings/${w.id}`}>
              <div className="flex items-center justify-between gap-2 text-xs uppercase tracking-wider opacity-75">
                <span>{w.status}</span>
                <span>{w.package === 'full_service' ? 'Full service' : 'Day-of'}</span>
              </div>
              <h2 className="mt-1 flex items-center justify-between gap-2">
                <span>{w.couple_name}</span>
                <ArrowUpRight size={18} />
              </h2>
              <p className="text-sm">
                {w.city}{w.venue ? ` · ${w.venue}` : ''} · {formatDateIST(w.start_date)} – {formatDateIST(w.end_date)}
              </p>
              <p className="mt-2 text-sm">
                <strong>{formatINR(w.budget_paise)}</strong> budget · {w.guest_count} guests · Planner:{' '}
                {staffById.get(w.planner_id) ?? 'Assigned staff'}
              </p>
              {w.consultation_at && (
                <p className="mt-1 text-xs opacity-75">
                  Consultation: {formatDateTimeIST(w.consultation_at)}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}

      {!loading && !loadError && filtered.length === 0 && (
        <div className="card">
          <p>No weddings match the current filter.</p>
        </div>
      )}
    </div>
  )
}
