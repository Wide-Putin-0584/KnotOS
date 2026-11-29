import GuestStats from '../guests/GuestStats'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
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

  // Enquiry / consultation form state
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

  // Confirmation booking deposit form state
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

  if (loading) {
    return (
      <section className="card">
        <p>Loading wedding overview…</p>
      </section>
    )
  }

  if (loadError || !wedding) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError || 'Wedding not found.'}</p>
        <Link to="/weddings">← Return to Wedding studio</Link>
      </section>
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
      // Keep idempotencyKey, paidAtLocal, reference, and amount intact for safe retry.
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
      <div className="card">
        <h2>Wedding brief</h2>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase opacity-70">Celebration dates</dt>
            <dd>{formatDateIST(wedding.start_date)} – {formatDateIST(wedding.end_date)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Location</dt>
            <dd>{wedding.city}{wedding.venue ? ` · ${wedding.venue}` : ''}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Theme & package</dt>
            <dd>{wedding.theme} · {wedding.package === 'full_service' ? 'Full service' : 'Day-of'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Client contact</dt>
            <dd>{wedding.contact_name} · {wedding.phone}{wedding.email ? ` · ${wedding.email}` : ''}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Budget & guests</dt>
            <dd>{formatINR(wedding.budget_paise)} · {wedding.guest_count} planned guests</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Planner & stage</dt>
            <dd>{plannerName} · <span className="capitalize">{wedding.status}</span></dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Consultation (IST)</dt>
            <dd>{formatDateTimeIST(wedding.consultation_at)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Confirmed at (IST)</dt>
            <dd>{formatDateTimeIST(wedding.confirmed_at)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase opacity-70">Planning checklist</dt>
            <dd>
              {tasks.length > 0 ? (
                <Link to="tasks">{doneTasks} / {tasks.length} tasks done →</Link>
              ) : (
                'Generated upon booking confirmation'
              )}
            </dd>
          </div>
        </dl>
      </div>

      {/* Stage & Agreement Workflow */}
      <div className="card space-y-4">
        <h2>Pipeline & confirmation</h2>

        {wedding.status === 'enquiry' && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">Schedule the consultation and move this lead to Consultation to issue an agreement.</p>
            <button type="button" disabled={savingEnquiry} onClick={() => void handleQuickStage('consultation')}>
              Start consultation
            </button>
          </div>
        )}

        {wedding.status === 'consultation' && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">Ready to present pricing and scope? Advance to Proposal or prepare the client agreement.</p>
            <button type="button" disabled={savingEnquiry} onClick={() => void handleQuickStage('proposal')}>
              Advance to proposal
            </button>
            <Link to="agreement">Prepare client agreement →</Link>
          </div>
        )}

        {wedding.status === 'proposal' && !agreement && (
          <p className="text-sm">
            Stage is Proposal. <Link to="agreement">Prepare and issue the client agreement →</Link>
          </p>
        )}

        {wedding.status === 'proposal' && agreement && !agreement.signed_at && (
          <p className="text-sm">
            Agreement issued for {formatINR(agreement.contract_paise)}. Awaiting client signature.{' '}
            <Link to="agreement">Manage signing link →</Link>
          </p>
        )}

        {wedding.status === 'proposal' && agreement?.signed_at && milestones && (
          <div className="space-y-4 border-t pt-4">
            <div>
              <h3>Confirm booking deposit (30% milestone)</h3>
              <p className="text-sm opacity-80">
                Signed by <strong>{agreement.signer_name}</strong> on {formatDateTimeIST(agreement.signed_at)}.
                Confirming atomically creates 30 planning tasks, 3 payment milestones, and records the booking receipt.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded border p-3">
                <div className="opacity-70">Booking (30% · due today IST)</div>
                <strong>{formatINR(milestones.booking)}</strong>
              </div>
              <div className="rounded border p-3">
                <div className="opacity-70">Advance (50% · 30 days pre-start)</div>
                <strong>{formatINR(milestones.advance)}</strong>
              </div>
              <div className="rounded border p-3">
                <div className="opacity-70">Final (20% · day after end)</div>
                <strong>{formatINR(milestones.final)}</strong>
              </div>
            </div>

            <form className="grid gap-4 sm:grid-cols-3" onSubmit={handleConfirm}>
              <label>
                Booking deposit received (₹ INR) *
                <input
                  required
                  value={depositInr}
                  onChange={(e) => setDepositInr(e.target.value)}
                />
              </label>

              <label>
                Bank / receipt reference *
                <input
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. NEFT-HDFC-1042"
                />
              </label>

              <label>
                Paid at (IST) *
                <input
                  required
                  type="datetime-local"
                  value={paidAtLocal}
                  onChange={(e) => setPaidAtLocal(e.target.value)}
                />
              </label>

              <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
                <button type="submit" disabled={confirming}>
                  {confirming ? 'Confirming wedding…' : 'Confirm wedding & generate 30 tasks'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIdempotencyKey(crypto.randomUUID())
                    setPaidAtLocal(nowDatetimeLocalIST())
                    setConfirmError('')
                  }}
                >
                  New attempt key
                </button>
                <span className="text-xs opacity-65">Idempotency key: {idempotencyKey.slice(0, 8)}…</span>
              </div>

              {confirmError && (
                <p role="alert" className="sm:col-span-3 text-sm text-red-700">
                  {confirmError}
                </p>
              )}
            </form>
          </div>
        )}

        {confirmResult && (
          <div role="status" className="rounded border border-emerald-700/30 bg-emerald-50 p-4 text-sm space-y-1">
            <p>
              <strong>
                {confirmResult.already_confirmed
                  ? 'Idempotent replay: wedding already confirmed with matching booking receipt.'
                  : 'Wedding confirmed!'}
              </strong>
            </p>
            <p>
              Created {confirmResult.task_count} planning tasks and {confirmResult.milestone_count} milestones.
              Booking payment ID: <code>{confirmResult.booking_payment_id}</code>.
            </p>
            <p>
              <Link to="tasks">Open 30-task planning board →</Link>
            </p>
          </div>
        )}

        {isConfirmedOrDone && (
          <div className="space-y-3">
            <p className="text-sm">
              Agreement signed ({formatINR(agreement?.contract_paise ?? 0)}).{' '}
              <Link to="agreement">View signed receipt →</Link> · <Link to="tasks">Open planning checklist ({doneTasks}/{tasks.length}) →</Link>
            </p>
            {wedding.status === 'confirmed' && (
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={!canComplete || completing} onClick={() => void handleComplete()}>
                  {completing ? 'Completing…' : 'Mark wedding completed'}
                </button>
                {!canComplete && (
                  <span className="text-xs opacity-75">
                    Available on or after {formatDateIST(wedding.end_date)} (IST).
                  </span>
                )}
                {completeError && <p role="alert" className="text-sm text-red-700">{completeError}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Enquiry & Consultation Editor */}
      <form className="card grid gap-4 sm:grid-cols-2" onSubmit={handleSaveEnquiry}>
        <div className="col-span-full">
          <h2>{isConfirmedOrDone ? 'Notes' : 'Consultation & enquiry details'}</h2>
          {termsFrozen && !isConfirmedOrDone && (
            <p className="text-xs opacity-75">
              An agreement has been issued, so couple identity, package, dates, venue, guest count, and budget are frozen.
              {!agreement?.signed_at && ' You can still schedule the consultation, update notes, or adjust pre-confirmation stage.'}
              {agreement?.signed_at && ' Once signed, confirm the booking deposit above to generate tasks.'}
            </p>
          )}
        </div>

        {!isConfirmedOrDone && !termsFrozen && (
          <>

            <label>
              Couple names *
              <input required value={coupleName} onChange={(e) => setCoupleName(e.target.value)} />
            </label>
            <label>
              Contact name *
              <input required value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </label>
            <label>
              Phone *
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <label>
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Source
              <select value={source} onChange={(e) => setSource(e.target.value as EnquiryInput['source'])}>
                <option value="call">Phone call</option>
                <option value="instagram">Instagram</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="referral">Referral</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>
              Package
              <select value={pkg} onChange={(e) => setPkg(e.target.value as Package)}>
                <option value="full_service">Full service</option>
                <option value="day_of">Day-of coordination</option>
              </select>
            </label>
            <label>
              City *
              <input required value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
            <label>
              Venue
              <input value={venue} onChange={(e) => setVenue(e.target.value)} />
            </label>
            <label>
              Theme *
              <input required value={theme} onChange={(e) => setTheme(e.target.value)} />
            </label>
            <label>
              Guest count *
              <input required type="number" min={1} step={1} value={guestCount} onChange={(e) => setGuestCount(e.target.value)} />
            </label>
            <label>
              Budget (₹ INR) *
              <input required value={budgetInr} onChange={(e) => setBudgetInr(e.target.value)} />
            </label>
            <label>
              Planner
              <select value={plannerId} onChange={(e) => setPlannerId(e.target.value)}>
                {staffList.map((member) => (
                  <option key={member.id} value={member.id}>{member.display_name}</option>
                ))}
              </select>
            </label>
            <label>
              Start date (IST) *
              <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </label>
            <label>
              End date (IST) *
              <input required type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          </>
        )}

        {!isConfirmedOrDone && !(agreement?.signed_at) && (
          <>
            <label>
              Pipeline stage
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as 'enquiry' | 'consultation' | 'proposal')}
              >
                <option value="enquiry">Enquiry</option>
                <option value="consultation">Consultation</option>
                <option value="proposal">Proposal</option>
              </select>
            </label>
            <label>
              Consultation date & time (IST)
              <input
                type="datetime-local"
                value={consultationLocal}
                onChange={(e) => setConsultationLocal(e.target.value)}
              />
            </label>
          </>
        )}

        <label className="sm:col-span-2">
          Notes
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {enquiryError && (
          <p role="alert" className="col-span-full text-sm text-red-700">{enquiryError}</p>
        )}
        {enquiryFeedback && (
          <p role="status" className="col-span-full text-sm text-emerald-800">{enquiryFeedback}</p>
        )}

        {!(agreement?.signed_at && !isConfirmedOrDone) && (
          <div className="col-span-full">
            <button type="submit" disabled={savingEnquiry}>
              {savingEnquiry ? 'Saving…' : isConfirmedOrDone ? 'Save notes' : 'Save details'}
            </button>
          </div>
        )}
      </form>
    </section>
  )
}
