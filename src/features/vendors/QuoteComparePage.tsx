import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { Award as AwardIcon, CheckCircle2, FileText, Plus, Trash2, Upload } from 'lucide-react'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import { getAgreement } from '../crm/service'
import { formatDateIST, formatDateTimeIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR, paiseToRupeesInput, parseRupeesToPaise } from '../../lib/money'
import type { Agreement, Award, QuoteLine, Quotation, UUID, Vendor, VendorSlot } from '../../types/domain'
import {
  computeLineItemsSum,
  createVendor,
  getQuotePdfUrl,
  listAwards,
  listQuotes,
  listSlots,
  listVendors,
  saveQuote,
  selectQuote,
  uploadQuotePdf,
} from './service'

interface LineDraft {
  label: string
  qty: string
  unitInr: string
}

export default function QuoteComparePage() {
  const { weddingId, slotId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [slot, setSlot] = useState<VendorSlot | null>(null)
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [quotes, setQuotes] = useState<Quotation[]>([])
  const [award, setAward] = useState<Award | null>(null)
  const [agreement, setAgreement] = useState<Agreement | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Form state for adding/updating a quotation
  const [vendorId, setVendorId] = useState('')
  const [quoteStatus, setQuoteStatus] = useState<'requested' | 'received'>('received')
  const [totalInr, setTotalInr] = useState('')
  const [perPlateInr, setPerPlateInr] = useState('')
  const [overtimeInr, setOvertimeInr] = useState('')
  const [menu, setMenu] = useState('')
  const [inclusions, setInclusions] = useState('')
  const [exclusions, setExclusions] = useState('')
  const [pdfPath, setPdfPath] = useState<string | null>(null)
  const [uploadingPdf, setUploadingPdf] = useState(false)
  const [lines, setLines] = useState<LineDraft[]>([])

  // Quick-add vendor inside quotation screen
  const [quickVendorOpen, setQuickVendorOpen] = useState(false)
  const [quickVendorName, setQuickVendorName] = useState('')
  const [quickVendorPhone, setQuickVendorPhone] = useState('')

  const [savingQuote, setSavingQuote] = useState(false)
  const [selectingId, setSelectingId] = useState<UUID | null>(null)
  const [openingPdfId, setOpeningPdfId] = useState<UUID | null>(null)
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')

  const loadAll = useCallback(async () => {
    if (!weddingId || !slotId) return
    try {
      setLoadError('')
      const [slotRows, vendorRows, quoteRows, awardRows, agrRow] = await Promise.all([
        listSlots(weddingId),
        listVendors(),
        listQuotes(weddingId, slotId),
        listAwards(weddingId),
        getAgreement(weddingId),
      ])
      const foundSlot = slotRows.find((s) => s.id === slotId) ?? null
      setSlot(foundSlot)
      setVendors(vendorRows)
      setQuotes(quoteRows)
      setAward(awardRows.find((a) => a.slot_id === slotId) ?? null)
      setAgreement(agrRow)

      if (foundSlot && !vendorId) {
        const matching = vendorRows.filter((v) => v.category === foundSlot.category)
        setVendorId((matching[0] ?? vendorRows[0])?.id ?? '')
      }
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load quotation comparison.')
    } finally {
      setLoading(false)
    }
  }, [weddingId, slotId, vendorId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])

  const sortedVendors = useMemo(() => {
    if (!slot) return vendors
    return [...vendors].sort((a, b) => {
      const aMatch = a.category === slot.category ? 0 : 1
      const bMatch = b.category === slot.category ? 0 : 1
      if (aMatch !== bMatch) return aMatch - bMatch
      return a.name.localeCompare(b.name)
    })
  }, [vendors, slot])

  const lowestTotal = useMemo(() => {
    const totals = quotes
      .filter((q) => q.status === 'received' && q.total_paise && q.total_paise > 0)
      .map((q) => q.total_paise as number)
    return totals.length ? Math.min(...totals) : null
  }, [quotes])

  const uniqueLineLabels = useMemo(() => {
    const seen = new Set<string>()
    const ordered: string[] = []
    for (const q of quotes) {
      for (const item of q.line_items) {
        const key = item.label.trim()
        if (key && !seen.has(key)) {
          seen.add(key)
          ordered.push(key)
        }
      }
    }
    return ordered
  }, [quotes])

  const guestBaseline = slot?.guest_count ?? outlet?.wedding.guest_count ?? null
  const agreementSigned = Boolean(agreement?.signed_at)

  function loadQuoteIntoForm(q: Quotation) {
    setVendorId(q.vendor_id)
    setQuoteStatus(q.status === 'requested' ? 'requested' : 'received')
    setTotalInr(q.total_paise ? paiseToRupeesInput(q.total_paise) : '')
    setPerPlateInr(q.per_plate_paise ? paiseToRupeesInput(q.per_plate_paise) : '')
    setOvertimeInr(q.overtime_hour_paise ? paiseToRupeesInput(q.overtime_hour_paise) : '')
    setMenu(q.menu ?? '')
    setInclusions(q.inclusions ?? '')
    setExclusions(q.exclusions ?? '')
    setPdfPath(q.pdf_path ?? null)
    setLines(
      q.line_items.map((item) => ({
        label: item.label,
        qty: String(item.qty),
        unitInr: paiseToRupeesInput(item.unit_paise),
      })),
    )
    setActionError('')
    setActionMessage(`Loaded ${vendorById.get(q.vendor_id)?.name ?? 'vendor'} quotation for editing.`)
  }

  function applyPerPlateTotal() {
    if (!guestBaseline || !perPlateInr.trim()) return
    try {
      const perPlate = parseRupeesToPaise(perPlateInr)
      setTotalInr(paiseToRupeesInput(perPlate * guestBaseline))
    } catch {
      // Ignore invalid draft
    }
  }

  function applyLinesTotal() {
    try {
      const parsed: QuoteLine[] = lines.map((line) => ({
        label: line.label.trim(),
        qty: Number(line.qty),
        unit_paise: parseRupeesToPaise(line.unitInr || '0'),
      }))
      const sum = computeLineItemsSum(parsed)
      setTotalInr(paiseToRupeesInput(sum))
    } catch {
      setActionError('Ensure all line items have valid quantities and INR amounts.')
    }
  }

  async function handlePdfUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !weddingId) return
    setActionError('')
    try {
      setUploadingPdf(true)
      const uploadedPath = await uploadQuotePdf(weddingId, file)
      setPdfPath(uploadedPath)
      setActionMessage(`Uploaded PDF: ${file.name}`)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'PDF upload failed.')
    } finally {
      setUploadingPdf(false)
      e.target.value = ''
    }
  }

  async function handleOpenPdf(q: Quotation) {
    if (!weddingId || !q.pdf_path) return
    setActionError('')
    if (!agreementSigned) {
      setActionError('Private quotation PDF downloads are restricted until the client agreement is signed.')
      return
    }
    try {
      setOpeningPdfId(q.id)
      const url = await getQuotePdfUrl(weddingId, q.pdf_path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to open quotation PDF.')
    } finally {
      setOpeningPdfId(null)
    }
  }

  async function handleQuickVendorCreate() {
    if (!slot || !quickVendorName.trim()) return
    setActionError('')
    try {
      const created = await createVendor({
        name: quickVendorName.trim(),
        category: slot.category,
        phone: quickVendorPhone.trim() || null,
      })
      setVendors((prev) => [...prev, created])
      setVendorId(created.id)
      setQuickVendorName('')
      setQuickVendorPhone('')
      setQuickVendorOpen(false)
      setActionMessage(`Added ${created.name} to directory.`)
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to create vendor.')
    }
  }

  async function handleSaveQuote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!weddingId || !slotId) return
    setActionError('')
    setActionMessage('')

    try {
      if (!vendorId) throw new AppError('VALIDATION', 'Select a vendor.')

      const parsedLines: QuoteLine[] = []
      for (const item of lines) {
        if (!item.label.trim()) {
          throw new AppError('VALIDATION', 'Every line item requires a label.')
        }
        const qty = Number(item.qty)
        if (!Number.isSafeInteger(qty) || qty <= 0) {
          throw new AppError('VALIDATION', `Invalid quantity for "${item.label}".`)
        }
        const unitPaise = parseRupeesToPaise(item.unitInr)
        parsedLines.push({ label: item.label.trim(), qty, unit_paise: unitPaise })
      }

      const perPlatePaise = perPlateInr.trim() ? parseRupeesToPaise(perPlateInr) : null
      const overtimePaise = overtimeInr.trim() ? parseRupeesToPaise(overtimeInr) : null
      let totalPaise = totalInr.trim() ? parseRupeesToPaise(totalInr) : null

      if (quoteStatus === 'received') {
        if (totalPaise === null || totalPaise <= 0) {
          if (parsedLines.length > 0) {
            totalPaise = computeLineItemsSum(parsedLines)
          } else if (perPlatePaise && guestBaseline) {
            totalPaise = perPlatePaise * guestBaseline
          }
        }
        if (totalPaise === null || totalPaise <= 0) {
          throw new AppError('VALIDATION', 'Received quotations require a positive total amount.')
        }
        if (parsedLines.length > 0) {
          const lineSum = computeLineItemsSum(parsedLines)
          if (lineSum !== totalPaise) {
            throw new AppError(
              'VALIDATION',
              `Line items sum (${formatINR(lineSum)}) must equal total quote (${formatINR(totalPaise)}).`,
            )
          }
        }
      }

      setSavingQuote(true)
      await saveQuote(weddingId, slotId, {
        vendor_id: vendorId,
        status: quoteStatus,
        total_paise: totalPaise,
        per_plate_paise: perPlatePaise,
        overtime_hour_paise: overtimePaise,
        menu: menu.trim() || null,
        inclusions: inclusions.trim() || null,
        exclusions: exclusions.trim() || null,
        pdf_path: pdfPath,
        line_items: parsedLines,
      })

      setTotalInr('')
      setPerPlateInr('')
      setOvertimeInr('')
      setMenu('')
      setInclusions('')
      setExclusions('')
      setPdfPath(null)
      setLines([])
      await loadAll()
      setActionMessage('Quotation saved.')
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to save quotation.')
    } finally {
      setSavingQuote(false)
    }
  }

  async function handleSelectWinner(quoteId: UUID) {
    if (!weddingId || !slotId) return
    setActionError('')
    setActionMessage('')
    try {
      setSelectingId(quoteId)
      const createdAward = await selectQuote(weddingId, slotId, quoteId)
      await loadAll()
      const winnerQuote = quotes.find((q) => q.id === quoteId)
      const winnerName = winnerQuote ? vendorById.get(winnerQuote.vendor_id)?.name : 'Vendor'
      setActionMessage(
        `${winnerName} selected at ${formatINR(createdAward.agreed_paise)}. Competing quotations have been closed.`,
      )
    } catch (err) {
      setActionError(err instanceof AppError ? err.message : 'Unable to select winning quotation.')
    } finally {
      setSelectingId(null)
    }
  }

  if (loading) {
    return (
      <section className="card">
        <p>Loading quotation comparison…</p>
      </section>
    )
  }

  if (loadError || !slot) {
    return (
      <section className="card space-y-3">
        <p role="alert" className="text-red-700">{loadError || 'Vendor slot not found.'}</p>
        <Link to={`/weddings/${weddingId}/vendors`}>← Return to Vendor sourcing</Link>
      </section>
    )
  }

  const winningQuote = award ? quotes.find((q) => q.id === award.quote_id) : undefined
  const winningVendor = winningQuote ? vendorById.get(winningQuote.vendor_id) : undefined

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link to={`/weddings/${weddingId}/vendors`} className="text-sm">← Back to Vendor sourcing</Link>
          <h1>{slot.label}</h1>
          <p className="text-sm opacity-75">
            Category: <span className="capitalize">{slot.category}</span>
            {guestBaseline ? ` · Reference headcount: ${guestBaseline} guests` : ''}
          </p>
        </div>
        {award && (
          <div className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm">
            <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
              <AwardIcon size={16} /> Awarded to {winningVendor?.name ?? 'Selected vendor'}
            </div>
            <div className="tabular-nums">
              Agreed baseline: <strong>{formatINR(award.agreed_paise)}</strong> · Due {formatDateIST(award.payment_due_on)}
            </div>
          </div>
        )}
      </div>

      {!agreementSigned && (
        <div role="status" className="card border-amber-600/30 bg-amber-50/70 text-sm">
          Signed client agreement is required before awarding a vendor or opening private PDF attachments.{' '}
          <Link to={`/weddings/${weddingId}/agreement`}>Open agreement →</Link>
        </div>
      )}

      {actionError && <p role="alert" className="card border-red-700/30 bg-red-50 text-sm text-red-800">{actionError}</p>}
      {actionMessage && <p role="status" className="card border-emerald-700/30 bg-emerald-50 text-sm text-emerald-900">{actionMessage}</p>}

      {/* Side-by-side cards */}
      {quotes.length === 0 ? (
        <div className="card">
          <p className="text-sm">No quotations recorded for this slot yet. Add a quotation request or received offer below.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {quotes.map((q) => {
              const vendor = vendorById.get(q.vendor_id)
              const isWinner = award?.quote_id === q.id || q.status === 'selected'
              const isLowest = !award && q.status === 'received' && q.total_paise !== null && q.total_paise === lowestTotal
              const canSelect = !award && agreementSigned && q.status === 'received' && Boolean(q.total_paise)

              return (
                <article
                  key={q.id}
                  className={`card flex flex-col justify-between gap-4 ${isWinner ? 'border-emerald-700 ring-1 ring-emerald-700/30' : ''}`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`rounded px-2 py-0.5 font-medium uppercase tracking-wide ${
                          q.status === 'selected'
                            ? 'bg-emerald-100 text-emerald-900'
                            : q.status === 'received'
                              ? 'bg-sky-100 text-sky-900'
                              : q.status === 'closed'
                                ? 'bg-stone-200 text-stone-700'
                                : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {q.status}
                      </span>
                      {isLowest && (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-900">
                          Lowest quote
                        </span>
                      )}
                    </div>

                    <div>
                      <h2>{vendor?.name ?? 'Vendor'}</h2>
                      <p className="text-xs opacity-75">
                        {[vendor?.contact_name, vendor?.phone].filter(Boolean).join(' · ') || 'No contact recorded'}
                      </p>
                    </div>

                    <div className="rounded border bg-white p-3 space-y-1">
                      <div className="text-xs uppercase opacity-70">Total quoted price</div>
                      <div className="text-2xl font-semibold tabular-nums">
                        {q.total_paise ? formatINR(q.total_paise) : 'Pending quote'}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80 tabular-nums">
                        <span>Per plate: {q.per_plate_paise ? formatINR(q.per_plate_paise) : '—'}</span>
                        <span>Overtime/hr: {q.overtime_hour_paise ? formatINR(q.overtime_hour_paise) : '—'}</span>
                      </div>
                    </div>

                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="text-xs font-semibold uppercase opacity-70">Menu / Scope</dt>
                        <dd className="whitespace-pre-wrap">{q.menu || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase opacity-70">Inclusions</dt>
                        <dd className="whitespace-pre-wrap">{q.inclusions || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase opacity-70">Exclusions</dt>
                        <dd className="whitespace-pre-wrap">{q.exclusions || '—'}</dd>
                      </div>
                    </dl>

                    {q.pdf_path && (
                      <button
                        type="button"
                        disabled={!agreementSigned || openingPdfId === q.id}
                        onClick={() => void handleOpenPdf(q)}
                        className="inline-flex items-center gap-1.5 text-xs"
                      >
                        <FileText size={14} />
                        {openingPdfId === q.id ? 'Opening PDF…' : 'View quotation PDF'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    {!award && (
                      <button
                        type="button"
                        disabled={!canSelect || selectingId !== null}
                        onClick={() => void handleSelectWinner(q.id)}
                      >
                        {selectingId === q.id
                          ? 'Selecting…'
                          : isWinner
                            ? 'Selected'
                            : `Select ${vendor?.name ?? 'winner'}`}
                      </button>
                    )}
                    {!award && (q.status === 'requested' || q.status === 'received') && (
                      <button type="button" onClick={() => loadQuoteIntoForm(q)}>
                        Edit quote
                      </button>
                    )}
                    {isWinner && (
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-800">
                        <CheckCircle2 size={16} /> Winning quotation locked ({formatDateTimeIST(award?.selected_at)})
                      </span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>

          {/* Side-by-side normalized line-item comparison table */}
          <div className="card overflow-x-auto space-y-3">
            <h2>Side-by-side breakdown</h2>
            <table>
              <thead>
                <tr>
                  <th>Comparison dimension</th>
                  {quotes.map((q) => (
                    <th key={q.id}>{vendorById.get(q.vendor_id)?.name ?? 'Vendor'}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-medium">Status</td>
                  {quotes.map((q) => (
                    <td key={q.id} className="capitalize">{q.status}</td>
                  ))}
                </tr>
                <tr>
                  <td className="font-medium">Total agreed / quoted</td>
                  {quotes.map((q) => (
                    <td key={q.id} className="font-semibold tabular-nums">
                      {q.total_paise ? formatINR(q.total_paise) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="font-medium">Per plate (informational)</td>
                  {quotes.map((q) => (
                    <td key={q.id} className="tabular-nums">
                      {q.per_plate_paise ? formatINR(q.per_plate_paise) : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="font-medium">Overtime / hour</td>
                  {quotes.map((q) => (
                    <td key={q.id} className="tabular-nums">
                      {q.overtime_hour_paise ? formatINR(q.overtime_hour_paise) : '—'}
                    </td>
                  ))}
                </tr>
                {uniqueLineLabels.map((label) => (
                  <tr key={label}>
                    <td>{label}</td>
                    {quotes.map((q) => {
                      const found = q.line_items.find((item) => item.label.trim() === label)
                      return (
                        <td key={q.id} className="tabular-nums text-sm">
                          {found ? (
                            <>
                              {formatINR(found.qty * found.unit_paise)}
                              {found.qty > 1 ? ` (${found.qty} × ${formatINR(found.unit_paise)})` : ''}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Save / Request Quotation Form */}
      {!award && (
        <form className="card grid gap-4 sm:grid-cols-2" onSubmit={handleSaveQuote}>
          <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
            <h2>Request or record quotation</h2>
            <button type="button" onClick={() => setQuickVendorOpen((v) => !v)}>
              {quickVendorOpen ? 'Close quick-add' : '+ Quick-add vendor'}
            </button>
          </div>

          {quickVendorOpen && (
            <div className="col-span-full grid gap-3 rounded border bg-stone-50 p-4 sm:grid-cols-3">
              <label>
                New {slot.category} vendor name
                <input
                  value={quickVendorName}
                  onChange={(e) => setQuickVendorName(e.target.value)}
                  placeholder="Vendor name"
                />
              </label>
              <label>
                Phone
                <input
                  value={quickVendorPhone}
                  onChange={(e) => setQuickVendorPhone(e.target.value)}
                  placeholder="Optional phone"
                />
              </label>
              <div className="flex items-end">
                <button type="button" onClick={() => void handleQuickVendorCreate()}>
                  Add to directory
                </button>
              </div>
            </div>
          )}

          <label>
            Vendor *
            <select required value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              {!sortedVendors.length && <option value="">Create a vendor first</option>}
              {sortedVendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.category})
                </option>
              ))}
            </select>
          </label>

          <label>
            Quotation status *
            <select
              value={quoteStatus}
              onChange={(e) => setQuoteStatus(e.target.value as 'requested' | 'received')}
            >
              <option value="received">Received (with pricing)</option>
              <option value="requested">Requested (awaiting vendor quote)</option>
            </select>
          </label>

          {quoteStatus === 'received' && (
            <>
              <label>
                Per-plate rate (₹ INR, optional)
                <input
                  value={perPlateInr}
                  onChange={(e) => setPerPlateInr(e.target.value)}
                  placeholder="e.g. 1650"
                />
              </label>

              <label>
                Extra-hour / overtime charge (₹ INR/hr, optional)
                <input
                  value={overtimeInr}
                  onChange={(e) => setOvertimeInr(e.target.value)}
                  placeholder="e.g. 35000"
                />
              </label>

              <div className="sm:col-span-2 flex flex-wrap items-end gap-3">
                <label className="flex-1 min-w-[220px]">
                  Total quotation price (₹ INR) *
                  <input
                    required
                    value={totalInr}
                    onChange={(e) => setTotalInr(e.target.value)}
                    placeholder="e.g. 660000"
                  />
                </label>
                {guestBaseline && (
                  <button type="button" onClick={applyPerPlateTotal}>
                    Calculate {guestBaseline} × per-plate
                  </button>
                )}
                {lines.length > 0 && (
                  <button type="button" onClick={applyLinesTotal}>
                    Use line-items sum
                  </button>
                )}
              </div>

              {/* Structured line items */}
              <div className="sm:col-span-2 space-y-2 rounded border p-4 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Structured line items (optional)</h3>
                    <p className="text-xs opacity-70">
                      When line items are provided, their total must match the total quotation price.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLines((prev) => [...prev, { label: '', qty: '1', unitInr: '' }])}
                  >
                    <span className="inline-flex items-center gap-1"><Plus size={14} /> Add line item</span>
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-12 items-end">
                    <label className="sm:col-span-5">
                      Item label
                      <input
                        required
                        value={line.label}
                        onChange={(e) =>
                          setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)))
                        }
                        placeholder="e.g. Food & Counters, Service Staff"
                      />
                    </label>
                    <label className="sm:col-span-2">
                      Qty
                      <input
                        required
                        type="number"
                        min={1}
                        step={1}
                        value={line.qty}
                        onChange={(e) =>
                          setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                        }
                      />
                    </label>
                    <label className="sm:col-span-4">
                      Unit price (₹ INR)
                      <input
                        required
                        value={line.unitInr}
                        onChange={(e) =>
                          setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, unitInr: e.target.value } : r)))
                        }
                        placeholder="e.g. 1650"
                      />
                    </label>
                    <div className="sm:col-span-1">
                      <button
                        type="button"
                        aria-label="Remove line item"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <label className="sm:col-span-2">
            Menu / deliverables
            <textarea
              rows={2}
              value={menu}
              onChange={(e) => setMenu(e.target.value)}
              placeholder="Courses, live counters, equipment list, crew size…"
            />
          </label>

          <label>
            Inclusions
            <textarea
              rows={2}
              value={inclusions}
              onChange={(e) => setInclusions(e.target.value)}
              placeholder="Setup, service staff, crockery, generator backup…"
            />
          </label>

          <label>
            Exclusions
            <textarea
              rows={2}
              value={exclusions}
              onChange={(e) => setExclusions(e.target.value)}
              placeholder="Bar license, overtime beyond 11 PM, taxes…"
            />
          </label>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2">
              <Upload size={15} /> Quotation PDF (private, max 10 MB)
              <input
                type="file"
                accept="application/pdf"
                disabled={uploadingPdf}
                onChange={(e) => void handlePdfUpload(e)}
              />
            </label>
            {uploadingPdf && <span className="text-xs">Uploading PDF…</span>}
            {pdfPath && <span className="text-xs text-emerald-800">Attached: <code>{pdfPath.split('/').pop()}</code></span>}
          </div>

          <div className="col-span-full">
            <button type="submit" disabled={savingQuote || uploadingPdf}>
              {savingQuote ? 'Saving quotation…' : 'Save quotation'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
