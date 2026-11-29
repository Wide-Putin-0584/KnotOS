import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  Select,
  Textarea,
} from '../../components/ui'
import GuestStats from '../guests/GuestStats'
import {
  formatDateIST,
  formatDateTimeIST,
  fromDatetimeLocalIST,
  nowDatetimeLocalIST,
  todayIST,
  toDatetimeLocalIST,
} from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { computeMilestonesSplit, formatINR, paiseToRupeesInput, parseRupeesToPaise } from '../../lib/money'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import type {
  Agreement,
  ConfirmationResult,
  EnquiryInput,
  Package,
  Staff,
  Task,
  Wedding,
} from '../../types/domain'
import {
  completeWedding,
  confirmWedding,
  getAgreement,
  getWedding,
  listStaff,
  listTasks,
  updateEnquiry,
} from './service'

export default function WeddingOverviewPage() {
  const { weddingId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [wedding, setWedding] = useState<Wedding | null>(outlet?.wedding ?? null)
  const [agreement, setAgreement] = useState<Agreement | null>(null)
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [coupleName, setCoupleName] = useState('')
  const [contactName, setContactName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [source, setSource] = useState<EnquiryInput['source']>('call')
  const [pkg, setPkg] = useState<Package>('full_service')
  const [city, setCity] = useState('')
  const [venue, setVenue] = useState('')
  const [theme, setTheme] = useState('')
  const [guestCount, setGuestCount] = useState('1')
  const [budgetInr, setBudgetInr] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [plannerId, setPlannerId] = useState('')
  const [stage, setStage] = useState<'enquiry' | 'consultation' | 'proposal'>('enquiry')
  const [consultationLocal, setConsultationLocal] = useState('')
  const [notes, setNotes] = useState('')
  const [savingEnquiry, setSavingEnquiry] = useState(false)
  const [enquiryFeedback, setEnquiryFeedback] = useState('')
  const [enquiryError, setEnquiryError] = useState('')

  const [depositInr, setDepositInr] = useState('')
  const [reference, setReference] = useState('')
  const [paidAtLocal, setPaidAtLocal] = useState(() => nowDatetimeLocalIST())
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID())
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [confirmResult, setConfirmResult] = useState<ConfirmationResult | null>(null)

  const [completing, setCompleting] = useState(false)
  const [completeError, setCompleteError] = useState('')

  const syncFormFromWedding = useCallback((w: Wedding) => {
    setCoupleName(w.couple_name)
    setContactName(w.contact_name)
    setPhone(w.phone)
    setEmail(w.email ?? '')
    setSource(w.source)
    setPkg(w.package)
    setCity(w.city)
    setVenue(w.venue ?? '')
    setTheme(w.theme)
    setGuestCount(String(w.guest_count))
    setBudgetInr(paiseToRupeesInput(w.budget_paise))
    setStartDate(w.start_date)
    setEndDate(w.end_date)
    setPlannerId(w.planner_id)
    if (w.status === 'enquiry' || w.status === 'consultation' || w.status === 'proposal') {
      setStage(w.status)
    }
    setConsultationLocal(toDatetimeLocalIST(w.consultation_at))
    setNotes(w.notes)
  }, [])

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [w, a, staffRows, taskRows] = await Promise.all([
        getWedding(weddingId),
        getAgreement(weddingId),
        listStaff(),
        listTasks(weddingId),
      ])
      setWedding(w)
      setAgreement(a)
      setStaffList(staffRows)
      setTasks(taskRows)
      syncFormFromWedding(w)
      if (a && a.contract_paise >= 100) {
        const split = computeMilestonesSplit(a.contract_paise)
        setDepositInr((prev) => prev || paiseToRupeesInput(split.booking))
      }
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load wedding details.')
    } finally {
      setLoading(false)
    }
  }, [weddingId, syncFormFromWedding])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const plannerName = useMemo(
    () => staffList.find((s) => s.id === wedding?.planner_id)?.display_name ?? 'Assigned planner',
    [staffList, wedding?.planner_id],
  )

  const milestones = useMemo(() => {
    if (!agreement || agreement.contract_paise < 100) return null
    return computeMilestonesSplit(agreement.contract_paise)
  }, [agreement])

  if (loading) return <LoadingSkeleton rows={4} label="Loading wedding overview" />
  if (loadError || !wedding) {
    return (
      <div className="space-y-3">
        <ErrorState message={loadError || 'Wedding not found.'} onRetry={() => void loadAll()} />
        <Link to="/weddings" className="text-sm font-medium text-[#6F4E37] no-underline hover:underline">
          ← Return to My Weddings
        </Link>
      </div>
    )
  }

  const isConfirmedOrDone = wedding.status === 'confirmed' || wedding.status === 'completed'
  const termsFrozen = Boolean(agreement)
  const doneTasks = tasks.filter((t) => t.status === 'done').length
  const canComplete = wedding.status === 'confirmed' && todayIST() >= wedding.end_date

  async function handleSaveEnquiry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!wedding) return
    setEnquiryError('')
    setEnquiryFeedback('')

    try {
      setSavingEnquiry(true)
      const consultationAt = consultationLocal ? fromDatetimeLocalIST(consultationLocal) : null

      if (isConfirmedOrDone) {
        await updateEnquiry(wedding.id, { notes })
      } else if (termsFrozen) {
        await updateEnquiry(wedding.id, {
          status: stage,
          consultation_at: consultationAt,
          notes,
        })
      } else {
        const parsedGuests = Number(guestCount)
        if (!Number.isSafeInteger(parsedGuests) || parsedGuests <= 0) {
          throw new AppError('VALIDATION', 'Guest count must be a positive integer.')
        }
        const budgetPaise = parseRupeesToPaise(budgetInr)
        if (budgetPaise <= 0) {
          throw new AppError('VALIDATION', 'Budget must be greater than ₹0.')
        }
        if (!startDate || !endDate || endDate < startDate) {
          throw new AppError('VALIDATION', 'End date must be on or after start date.')
        }
        await updateEnquiry(wedding.id, {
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
          planner_id: plannerId,
          status: stage,
          consultation_at: consultationAt,
          notes,
        })
      }

      await Promise.all([loadAll(), outlet?.reloadWedding()])
      setEnquiryFeedback('Wedding details saved.')
    } catch (err) {
      setEnquiryError(err instanceof AppError ? err.message : 'Unable to save changes.')
    } finally {
      setSavingEnquiry(false)
    }
  }

  async function handleQuickStage(nextStatus: 'consultation' | 'proposal') {
    if (!wedding) return
    setEnquiryError('')
    setEnquiryFeedback('')
    try {
      setSavingEnquiry(true)
      const consultationAt = consultationLocal ? fromDatetimeLocalIST(consultationLocal) : wedding.consultation_at
      await updateEnquiry(wedding.id, {
        status: nextStatus,
        consultation_at: consultationAt,
      })
      await Promise.all([loadAll(), outlet?.reloadWedding()])
      setEnquiryFeedback(`Stage updated to ${nextStatus}.`)
    } catch (err) {
      setEnquiryError(err instanceof AppError ? err.message : 'Unable to update stage.')
    } finally {
      setSavingEnquiry(false)
    }
  }

  async function handleConfirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!wedding) return
    setConfirmError('')

    try {
      const amountPaise = parseRupeesToPaise(depositInr)
      if (amountPaise <= 0) {
        throw new AppError('VALIDATION', 'Booking deposit amount must be positive.')
      }
      const cleanRef = reference.trim()
      if (!cleanRef) {
        throw new AppError('VALIDATION', 'Enter a bank or cash receipt reference.')
      }
      const paidAt = fromDatetimeLocalIST(paidAtLocal)
      if (!paidAt) {
        throw new AppError('VALIDATION', 'Enter a valid payment date and time in IST.')
      }

      setConfirming(true)
      const result = await confirmWedding(wedding.id, {
        amount_paise: amountPaise,
        reference: cleanRef,
        paid_at: paidAt,
        idempotency_key: idempotencyKey,
      })
      setConfirmResult(result)
      await Promise.all([loadAll(), outlet?.reloadWedding()])
    } catch (err) {
      setConfirmError(err instanceof AppError ? err.message : 'Booking confirmation failed.')
    } finally {
      setConfirming(false)
    }
  }

  async function handleComplete() {
    if (!wedding) return
    setCompleteError('')
    try {
      setCompleting(true)
      await completeWedding(wedding.id)
      await Promise.all([loadAll(), outlet?.reloadWedding()])
    } catch (err) {
      setCompleteError(err instanceof AppError ? err.message : 'Unable to mark wedding completed.')
    } finally {
      setCompleting(false)
    }
  }

  return (
    <section className="space-y-6">
      {weddingId && <GuestStats weddingId={weddingId} />}

      <Card className="space-y-4">
        <CardHeader title="Wedding Brief" subtitle="Core celebration scope and contact details" />
        <dl className="grid gap-4 sm:grid-cols-3 text-sm">
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Celebration dates</dt>
            <dd className="mt-1 font-medium text-[#29211C]">
              {formatDateIST(wedding.start_date)} – {formatDateIST(wedding.end_date)}
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Location</dt>
            <dd className="mt-1 font-medium text-[#29211C]">
              {wedding.city}{wedding.venue ? ` · ${wedding.venue}` : ''}
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Theme &amp; package</dt>
            <dd className="mt-1 font-medium text-[#29211C]">
              {wedding.theme} · {wedding.package === 'full_service' ? 'Full service' : 'Day-of'}
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Client contact</dt>
            <dd className="mt-1 font-medium text-[#29211C]">
              {wedding.contact_name} · {wedding.phone}{wedding.email ? ` · ${wedding.email}` : ''}
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Budget &amp; guests</dt>
            <dd className="mt-1 font-medium text-[#29211C] tabular-nums">
              {formatINR(wedding.budget_paise)} · {wedding.guest_count} planned guests
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Planner &amp; stage</dt>
            <dd className="mt-1 flex items-center gap-2 font-medium text-[#29211C]">
              <span>{plannerName}</span>
              <Badge tone="lavender">{wedding.status}</Badge>
            </dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Consultation (IST)</dt>
            <dd className="mt-1 text-[#29211C]">{formatDateTimeIST(wedding.consultation_at)}</dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Confirmed at (IST)</dt>
            <dd className="mt-1 text-[#29211C]">{formatDateTimeIST(wedding.confirmed_at)}</dd>
          </div>
          <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">Planning checklist</dt>
            <dd className="mt-1">
              {tasks.length > 0 ? (
                <Link to="tasks" className="font-semibold text-[#6F4E37] no-underline hover:underline">
                  {doneTasks} / {tasks.length} tasks done →
                </Link>
              ) : (
                <span className="text-[#615349]">Generated upon booking confirmation</span>
              )}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Pipeline & Confirmation */}
      <Card className="space-y-4">
        <CardHeader title="Pipeline & Confirmation" subtitle="Advance workflow stages and record booking confirmation" />

        {wedding.status === 'enquiry' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4">
            <p className="text-sm text-[#615349]">
              Schedule the consultation and move this lead to Consultation to issue an agreement.
            </p>
            <Button disabled={savingEnquiry} onClick={() => void handleQuickStage('consultation')}>
              Start consultation
            </Button>
          </div>
        )}

        {wedding.status === 'consultation' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4">
            <p className="text-sm text-[#615349]">
              Ready to present pricing and scope? Advance to Proposal or prepare the client agreement.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={savingEnquiry} onClick={() => void handleQuickStage('proposal')}>
                Advance to proposal
              </Button>
              <Link to="agreement" className="text-sm font-semibold text-[#6F4E37] no-underline hover:underline">
                Prepare client agreement →
              </Link>
            </div>
          </div>
        )}

        {wedding.status === 'proposal' && !agreement && (
          <p className="text-sm text-[#615349]">
            Stage is Proposal.{' '}
            <Link to="agreement" className="font-semibold text-[#6F4E37] no-underline hover:underline">
              Prepare and issue the client agreement →
            </Link>
          </p>
        )}

        {wedding.status === 'proposal' && agreement && !agreement.signed_at && (
          <p className="text-sm text-[#615349]">
            Agreement issued for <strong className="text-[#29211C]">{formatINR(agreement.contract_paise)}</strong>. Awaiting
            client signature.{' '}
            <Link to="agreement" className="font-semibold text-[#6F4E37] no-underline hover:underline">
              Manage signing link →
            </Link>
          </p>
        )}

        {wedding.status === 'proposal' && agreement?.signed_at && milestones && (
          <div className="space-y-4 border-t border-[#E5E4E2] pt-4">
            <div>
              <h3 className="font-editorial text-lg font-semibold">Confirm booking deposit (30% milestone)</h3>
              <p className="text-sm text-[#615349]">
                Signed by <strong className="text-[#29211C]">{agreement.signer_name}</strong> on{' '}
                {formatDateTimeIST(agreement.signed_at)}. Confirming atomically creates 30 planning tasks, 3 payment
                milestones, and records the booking receipt.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] p-3.5">
                <div className="text-xs text-[#615349]">Booking (30% · due today IST)</div>
                <strong className="mt-1 block text-base text-[#29211C] tabular-nums">
                  {formatINR(milestones.booking)}
                </strong>
              </div>
              <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                <div className="text-xs text-[#615349]">Advance (50% · 30 days pre-start)</div>
                <strong className="mt-1 block text-base text-[#29211C] tabular-nums">
                  {formatINR(milestones.advance)}
                </strong>
              </div>
              <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                <div className="text-xs text-[#615349]">Final (20% · day after end)</div>
                <strong className="mt-1 block text-base text-[#29211C] tabular-nums">
                  {formatINR(milestones.final)}
                </strong>
              </div>
            </div>

            <form className="grid gap-4 sm:grid-cols-3" onSubmit={handleConfirm}>
              <Field label="Booking deposit received (₹ INR) *">
                <Input required value={depositInr} onChange={(e) => setDepositInr(e.target.value)} />
              </Field>

              <Field label="Bank / receipt reference *">
                <Input
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. NEFT-HDFC-1042"
                />
              </Field>

              <Field label="Paid at (IST) *">
                <Input
                  required
                  type="datetime-local"
                  value={paidAtLocal}
                  onChange={(e) => setPaidAtLocal(e.target.value)}
                />
              </Field>

              <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={confirming}>
                  {confirming ? 'Confirming wedding…' : 'Confirm wedding & generate 30 tasks'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setIdempotencyKey(crypto.randomUUID())
                    setPaidAtLocal(nowDatetimeLocalIST())
                    setConfirmError('')
                  }}
                >
                  New attempt key
                </Button>
                <span className="text-xs text-[#615349]">Idempotency: {idempotencyKey.slice(0, 8)}…</span>
              </div>

              {confirmError && (
                <div className="sm:col-span-3">
                  <AlertBanner tone="danger">{confirmError}</AlertBanner>
                </div>
              )}
            </form>
          </div>
        )}

        {confirmResult && (
          <AlertBanner tone="success">
            <div>
              <strong>
                {confirmResult.already_confirmed
                  ? 'Idempotent replay: wedding already confirmed with matching booking receipt.'
                  : 'Wedding confirmed!'}
              </strong>
              <p className="mt-1 text-xs">
                Created {confirmResult.task_count} planning tasks and {confirmResult.milestone_count} milestones.
                Booking payment ID: <code>{confirmResult.booking_payment_id}</code>.{' '}
                <Link to="tasks" className="font-semibold text-[#6F4E37] underline">
                  Open 30-task planning board →
                </Link>
              </p>
            </div>
          </AlertBanner>
        )}

        {isConfirmedOrDone && (
          <div className="space-y-3">
            <p className="text-sm text-[#615349]">
              Agreement signed ({formatINR(agreement?.contract_paise ?? 0)}).{' '}
              <Link to="agreement" className="font-semibold text-[#6F4E37] no-underline hover:underline">
                View signed receipt →
              </Link>{' '}
              ·{' '}
              <Link to="tasks" className="font-semibold text-[#6F4E37] no-underline hover:underline">
                Open planning checklist ({doneTasks}/{tasks.length}) →
              </Link>
            </p>
            {wedding.status === 'confirmed' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" disabled={!canComplete || completing} onClick={() => void handleComplete()}>
                  {completing ? 'Completing…' : 'Mark wedding completed'}
                </Button>
                {!canComplete && (
                  <span className="text-xs text-[#615349]">
                    Available on or after {formatDateIST(wedding.end_date)} (IST).
                  </span>
                )}
                {completeError && <AlertBanner tone="danger">{completeError}</AlertBanner>}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Consultation & Enquiry Editor */}
      <Card>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSaveEnquiry}>
          <div className="col-span-full space-y-1">
            <h2 className="font-editorial text-xl font-semibold">
              {isConfirmedOrDone ? 'Notes' : 'Consultation & Enquiry Details'}
            </h2>
            {termsFrozen && !isConfirmedOrDone && (
              <p className="text-xs text-[#615349]">
                An agreement has been issued, so couple identity, package, dates, venue, guest count, and budget are
                frozen.
                {!agreement?.signed_at &&
                  ' You can still schedule the consultation, update notes, or adjust pre-confirmation stage.'}
                {agreement?.signed_at && ' Once signed, confirm the booking deposit above to generate tasks.'}
              </p>
            )}
          </div>

          {!isConfirmedOrDone && !termsFrozen && (
            <>
              <Field label="Couple names *">
                <Input required value={coupleName} onChange={(e) => setCoupleName(e.target.value)} />
              </Field>
              <Field label="Contact name *">
                <Input required value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </Field>
              <Field label="Phone *">
                <Input required value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Email">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Source">
                <Select value={source} onChange={(e) => setSource(e.target.value as EnquiryInput['source'])}>
                  <option value="call">Phone call</option>
                  <option value="instagram">Instagram</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="referral">Referral</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
              <Field label="Package">
                <Select value={pkg} onChange={(e) => setPkg(e.target.value as Package)}>
                  <option value="full_service">Full service</option>
                  <option value="day_of">Day-of coordination</option>
                </Select>
              </Field>
              <Field label="City *">
                <Input required value={city} onChange={(e) => setCity(e.target.value)} />
              </Field>
              <Field label="Venue">
                <Input value={venue} onChange={(e) => setVenue(e.target.value)} />
              </Field>
              <Field label="Theme *">
                <Input required value={theme} onChange={(e) => setTheme(e.target.value)} />
              </Field>
              <Field label="Guest count *">
                <Input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={guestCount}
                  onChange={(e) => setGuestCount(e.target.value)}
                />
              </Field>
              <Field label="Budget (₹ INR) *">
                <Input required value={budgetInr} onChange={(e) => setBudgetInr(e.target.value)} />
              </Field>
              <Field label="Planner">
                <Select value={plannerId} onChange={(e) => setPlannerId(e.target.value)}>
                  {staffList.map((member) => (
                    <option key={member.id} value={member.id}>{member.display_name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Start date (IST) *">
                <Input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label="End date (IST) *">
                <Input
                  required
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </>
          )}

          {!isConfirmedOrDone && !(agreement?.signed_at) && (
            <>
              <Field label="Pipeline stage">
                <Select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as 'enquiry' | 'consultation' | 'proposal')}
                >
                  <option value="enquiry">Enquiry</option>
                  <option value="consultation">Consultation</option>
                  <option value="proposal">Proposal</option>
                </Select>
              </Field>
              <Field label="Consultation date & time (IST)">
                <Input
                  type="datetime-local"
                  value={consultationLocal}
                  onChange={(e) => setConsultationLocal(e.target.value)}
                />
              </Field>
            </>
          )}

          <Field label="Notes" className="sm:col-span-2">
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          {enquiryError && (
            <div className="col-span-full">
              <AlertBanner tone="danger">{enquiryError}</AlertBanner>
            </div>
          )}
          {enquiryFeedback && (
            <div className="col-span-full">
              <AlertBanner tone="success">{enquiryFeedback}</AlertBanner>
            </div>
          )}

          {!(agreement?.signed_at && !isConfirmedOrDone) && (
            <div className="col-span-full">
              <Button type="submit" disabled={savingEnquiry}>
                {savingEnquiry ? 'Saving…' : isConfirmedOrDone ? 'Save notes' : 'Save details'}
              </Button>
            </div>
          )}
        </form>
      </Card>
    </section>
  )
}
