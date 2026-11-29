import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { Award as AwardIcon, CheckCircle2, FileText, Plus, Trash2, Upload } from 'lucide-react'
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
  statusTone,
  Textarea,
} from '../../components/ui'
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
        if (!item.label.trim()) throw new AppError('VALIDATION', 'Every line item requires a label.')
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
          if (parsedLines.length > 0) totalPaise = computeLineItemsSum(parsedLines)
          else if (perPlatePaise && guestBaseline) totalPaise = perPlatePaise * guestBaseline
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

  if (loading) return <LoadingSkeleton rows={5} label="Loading quotation comparison" />
  if (loadError || !slot) {
    return (
      <div className="space-y-3">
        <ErrorState message={loadError || 'Vendor slot not found.'} onRetry={() => void loadAll()} />
        <Link to={`/weddings/${weddingId}/vendors`} className="text-sm font-medium text-[#6F4E37] no-underline hover:underline">
          ← Return to Vendor sourcing
        </Link>
      </div>
    )
  }

  const winningQuote = award ? quotes.find((q) => q.id === award.quote_id) : undefined
  const winningVendor = winningQuote ? vendorById.get(winningQuote.vendor_id) : undefined

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link to={`/weddings/${weddingId}/vendors`} className="text-xs font-semibold uppercase tracking-wider text-[#6F4E37] no-underline hover:underline">
            ← Back to Vendor sourcing
          </Link>
          <h2 className="font-editorial text-2xl font-semibold text-[#29211C]">{slot.label}</h2>
          <p className="text-sm text-[#615349]">
            Category: <span className="capitalize">{slot.category}</span>
            {guestBaseline ? ` · Reference headcount: ${guestBaseline} guests` : ''}
          </p>
        </div>
        {award && (
          <div className="rounded-2xl border border-[#D6CBE8] bg-[#F4F1F9] px-4 py-3 text-sm">
            <div className="inline-flex items-center gap-1.5 font-semibold text-[#29211C]">
              <AwardIcon size={16} className="text-[#6F4E37]" /> Awarded to {winningVendor?.name ?? 'Selected vendor'}
            </div>
            <div className="tabular-nums text-[#615349]">
              Agreed baseline: <strong className="text-[#29211C]">{formatINR(award.agreed_paise)}</strong> · Due{' '}
              {formatDateIST(award.payment_due_on)}
            </div>
          </div>
        )}
      </div>

      {!agreementSigned && (
        <AlertBanner tone="warning">
          Signed client agreement is required before awarding a vendor or opening private PDF attachments.{' '}
          <Link to={`/weddings/${weddingId}/agreement`} className="font-semibold text-[#6F4E37] underline">
            Open agreement →
          </Link>
        </AlertBanner>
      )}

      {actionError && <AlertBanner tone="danger">{actionError}</AlertBanner>}
      {actionMessage && <AlertBanner tone="success">{actionMessage}</AlertBanner>}

      {quotes.length === 0 ? (
        <EmptyState
          title="No quotations recorded yet"
          description="Use the form below to request or enter quotations for side-by-side comparison."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {quotes.map((q) => {
              const vendor = vendorById.get(q.vendor_id)
              const isWinner = award?.quote_id === q.id || q.status === 'selected'
              const isLowest =
                !award && q.status === 'received' && q.total_paise !== null && q.total_paise === lowestTotal
              const canSelect = !award && agreementSigned && q.status === 'received' && Boolean(q.total_paise)

              return (
                <Card
                  key={q.id}
                  className={`flex flex-col justify-between gap-4 ${
                    isWinner ? 'border-[#6F4E37] ring-2 ring-[#6F4E37]/20' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                      {isLowest && <Badge tone="lavender">Lowest quote</Badge>}
                    </div>

                    <div>
                      <h3 className="font-editorial text-xl font-semibold text-[#29211C]">
                        {vendor?.name ?? 'Vendor'}
                      </h3>
                      <p className="text-xs text-[#615349]">
                        {[vendor?.contact_name, vendor?.phone].filter(Boolean).join(' · ') || 'No contact recorded'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3.5 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#615349]">
                        Total quoted price
                      </div>
                      <div className="text-2xl font-bold text-[#29211C] tabular-nums">
                        {q.total_paise ? formatINR(q.total_paise) : 'Pending quote'}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#615349] tabular-nums">
                        <span>Per plate: {q.per_plate_paise ? formatINR(q.per_plate_paise) : '—'}</span>
                        <span>Overtime/hr: {q.overtime_hour_paise ? formatINR(q.overtime_hour_paise) : '—'}</span>
                      </div>
                    </div>

                    <dl className="space-y-2 text-sm">
                      <div>
                        <dt className="text-[11px] font-semibold uppercase text-[#615349]">Menu / Scope</dt>
                        <dd className="whitespace-pre-wrap text-[#29211C]">{q.menu || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase text-[#615349]">Inclusions</dt>
                        <dd className="whitespace-pre-wrap text-[#29211C]">{q.inclusions || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase text-[#615349]">Exclusions</dt>
                        <dd className="whitespace-pre-wrap text-[#29211C]">{q.exclusions || '—'}</dd>
                      </div>
                    </dl>

                    {q.pdf_path && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={!agreementSigned || openingPdfId === q.id}
                        onClick={() => void handleOpenPdf(q)}
                      >
                        <FileText size={14} />
                        {openingPdfId === q.id ? 'Opening PDF…' : 'View quotation PDF'}
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-[#E5E4E2] pt-3">
                    {!award && (
                      <Button
                        disabled={!canSelect || selectingId !== null}
                        onClick={() => void handleSelectWinner(q.id)}
                      >
                        {selectingId === q.id ? 'Selecting…' : `Select ${vendor?.name ?? 'winner'}`}
                      </Button>
                    )}
                    {!award && (q.status === 'requested' || q.status === 'received') && (
                      <Button variant="secondary" onClick={() => loadQuoteIntoForm(q)}>
                        Edit quote
                      </Button>
                    )}
                    {isWinner && (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6F4E37]">
                        <CheckCircle2 size={16} /> Winning quotation locked ({formatDateTimeIST(award?.selected_at)})
                      </span>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>

          <Card className="space-y-3">
            <CardHeader title="Side-by-Side Breakdown" subtitle="Normalized line items and commercial terms" />
            <DataTable
              headers={[
                'Comparison dimension',
                ...quotes.map((q) => vendorById.get(q.vendor_id)?.name ?? 'Vendor'),
              ]}
            >
              <tr>
                <td className="px-4 py-3 font-medium">Status</td>
                {quotes.map((q) => (
                  <td key={q.id} className="px-4 py-3">
                    <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Total agreed / quoted</td>
                {quotes.map((q) => (
                  <td key={q.id} className="px-4 py-3 font-bold tabular-nums">
                    {q.total_paise ? formatINR(q.total_paise) : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Per plate (informational)</td>
                {quotes.map((q) => (
                  <td key={q.id} className="px-4 py-3 tabular-nums">
                    {q.per_plate_paise ? formatINR(q.per_plate_paise) : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium">Overtime / hour</td>
                {quotes.map((q) => (
                  <td key={q.id} className="px-4 py-3 tabular-nums">
                    {q.overtime_hour_paise ? formatINR(q.overtime_hour_paise) : '—'}
                  </td>
                ))}
              </tr>
              {uniqueLineLabels.map((label) => (
                <tr key={label}>
                  <td className="px-4 py-3">{label}</td>
                  {quotes.map((q) => {
                    const found = q.line_items.find((item) => item.label.trim() === label)
                    return (
                      <td key={q.id} className="px-4 py-3 text-sm tabular-nums">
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
            </DataTable>
          </Card>
        </>
      )}

      {!award && (
        <Card>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSaveQuote}>
            <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-semibold">Request or Record Quotation</h3>
              <Button variant="lavender" size="sm" onClick={() => setQuickVendorOpen((v) => !v)}>
                {quickVendorOpen ? 'Close quick-add' : '+ Quick-add vendor'}
              </Button>
            </div>

            {quickVendorOpen && (
              <div className="col-span-full grid gap-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 sm:grid-cols-3">
                <Field label={`New ${slot.category} vendor name`}>
                  <Input
                    value={quickVendorName}
                    onChange={(e) => setQuickVendorName(e.target.value)}
                    placeholder="Vendor name"
                  />
                </Field>
                <Field label="Phone">
                  <Input
                    value={quickVendorPhone}
                    onChange={(e) => setQuickVendorPhone(e.target.value)}
                    placeholder="Optional phone"
                  />
                </Field>
                <div className="flex items-end">
                  <Button variant="secondary" onClick={() => void handleQuickVendorCreate()}>
                    Add to directory
                  </Button>
                </div>
              </div>
            )}

            <Field label="Vendor *">
              <Select required value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                {!sortedVendors.length && <option value="">Create a vendor first</option>}
                {sortedVendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.category})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Quotation status *">
              <Select
                value={quoteStatus}
                onChange={(e) => setQuoteStatus(e.target.value as 'requested' | 'received')}
              >
                <option value="received">Received (with pricing)</option>
                <option value="requested">Requested (awaiting vendor quote)</option>
              </Select>
            </Field>

            {quoteStatus === 'received' && (
              <>
                <Field label="Per-plate rate (₹ INR, optional)">
                  <Input value={perPlateInr} onChange={(e) => setPerPlateInr(e.target.value)} placeholder="e.g. 1650" />
                </Field>

                <Field label="Extra-hour / overtime charge (₹ INR/hr, optional)">
                  <Input value={overtimeInr} onChange={(e) => setOvertimeInr(e.target.value)} placeholder="e.g. 35000" />
                </Field>

                <div className="sm:col-span-2 flex flex-wrap items-end gap-3">
                  <Field label="Total quotation price (₹ INR) *" className="min-w-[220px] flex-1">
                    <Input required value={totalInr} onChange={(e) => setTotalInr(e.target.value)} placeholder="e.g. 660000" />
                  </Field>
                  {guestBaseline && (
                    <Button variant="secondary" onClick={applyPerPlateTotal}>
                      Calculate {guestBaseline} × per-plate
                    </Button>
                  )}
                  {lines.length > 0 && (
                    <Button variant="secondary" onClick={applyLinesTotal}>
                      Use line-items sum
                    </Button>
                  )}
                </div>

                <div className="sm:col-span-2 space-y-3 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[#29211C]">Structured line items (optional)</h4>
                      <p className="text-xs text-[#615349]">
                        When line items are provided, their total must match the total quotation price.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setLines((prev) => [...prev, { label: '', qty: '1', unitInr: '' }])}
                    >
                      <Plus size={14} /> Add line item
                    </Button>
                  </div>

                  {lines.map((line, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-12 items-end">
                      <Field label="Item label" className="sm:col-span-5">
                        <Input
                          required
                          value={line.label}
                          onChange={(e) =>
                            setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)))
                          }
                          placeholder="e.g. Food & Counters"
                        />
                      </Field>
                      <Field label="Qty" className="sm:col-span-2">
                        <Input
                          required
                          type="number"
                          min={1}
                          step={1}
                          value={line.qty}
                          onChange={(e) =>
                            setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                          }
                        />
                      </Field>
                      <Field label="Unit price (₹)" className="sm:col-span-4">
                        <Input
                          required
                          value={line.unitInr}
                          onChange={(e) =>
                            setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, unitInr: e.target.value } : r)))
                          }
                          placeholder="e.g. 1650"
                        />
                      </Field>
                      <div className="sm:col-span-1">
                        <Button
                          variant="danger"
                          size="sm"
                          aria-label="Remove line item"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <Field label="Menu / deliverables" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={menu}
                onChange={(e) => setMenu(e.target.value)}
                placeholder="Courses, live counters, equipment list, crew size…"
              />
            </Field>

            <Field label="Inclusions">
              <Textarea
                rows={2}
                value={inclusions}
                onChange={(e) => setInclusions(e.target.value)}
                placeholder="Setup, service staff, crockery, generator backup…"
              />
            </Field>

            <Field label="Exclusions">
              <Textarea
                rows={2}
                value={exclusions}
                onChange={(e) => setExclusions(e.target.value)}
                placeholder="Bar license, overtime beyond 11 PM, taxes…"
              />
            </Field>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-2 text-xs font-medium text-[#29211C] hover:border-[#6F4E37]/40">
                <Upload size={14} className="text-[#6F4E37]" />
                <span>Quotation PDF (private, max 10 MB)</span>
                <input
                  type="file"
                  accept="application/pdf"
                  disabled={uploadingPdf}
                  onChange={(e) => void handlePdfUpload(e)}
                  className="text-xs"
                />
              </label>
              {uploadingPdf && <span className="text-xs text-[#615349]">Uploading PDF…</span>}
              {pdfPath && (
                <span className="text-xs font-medium text-[#6F4E37]">
                  Attached: <code>{pdfPath.split('/').pop()}</code>
                </span>
              )}
            </div>

            <div className="col-span-full">
              <Button type="submit" disabled={savingQuote || uploadingPdf}>
                {savingQuote ? 'Saving quotation…' : 'Save quotation'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </section>
  )
}
