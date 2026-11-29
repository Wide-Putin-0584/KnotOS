import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { Copy, Download, FileSignature, Printer, RefreshCw } from 'lucide-react'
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
  Textarea,
} from '../../components/ui'
import { formatDateIST, formatDateTimeIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { computeMilestonesSplit, formatINR, paiseToRupeesInput, parseRupeesToPaise } from '../../lib/money'
import type { WeddingOutletContext } from '../../layouts/WeddingLayout'
import type { Agreement, Wedding } from '../../types/domain'
import { getAgreement, getWedding, issueAgreement, updateEnquiry } from './service'

function stripStoredContractSuffix(storedTerms: string): string {
  return storedTerms.replace(/\n\nContract amount \(paise\): \d+$/, '')
}

function buildDefaultTerms(w: Wedding): string {
  const pkgLabel =
    w.package === 'full_service' ? 'Full-service wedding planning & execution' : 'Day-of coordination'
  return [
    `Scope: ${pkgLabel} for ${w.couple_name} in ${w.city}${w.venue ? ` (${w.venue})` : ''}.`,
    `Celebration dates: ${formatDateIST(w.start_date)} to ${formatDateIST(w.end_date)} (IST).`,
    `Theme: ${w.theme}. Estimated guest count: ${w.guest_count}.`,
    'Payment schedule: 30% booking deposit upon confirmation, 50% advance 30 days prior to start date, and 20% final settlement 1 day after the wedding.',
  ].join('\n')
}

export default function AgreementPage() {
  const { weddingId } = useParams()
  const outlet = useOutletContext<WeddingOutletContext | undefined>()

  const [wedding, setWedding] = useState<Wedding | null>(outlet?.wedding ?? null)
  const [agreement, setAgreement] = useState<Agreement | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [contractInr, setContractInr] = useState('')
  const [terms, setTerms] = useState('')
  const [issuedToken, setIssuedToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    if (!weddingId) return
    try {
      setLoadError('')
      const [w, a] = await Promise.all([getWedding(weddingId), getAgreement(weddingId)])
      setWedding(w)
      setAgreement(a)
      setContractInr((prev) => prev || paiseToRupeesInput(a?.contract_paise ?? w.budget_paise))
      setTerms((prev) => prev || (a ? stripStoredContractSuffix(a.terms) : buildDefaultTerms(w)))
    } catch (err) {
      setLoadError(err instanceof AppError ? err.message : 'Unable to load agreement.')
    } finally {
      setLoading(false)
    }
  }, [weddingId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const previewSplit = useMemo(() => {
    try {
      const paise = parseRupeesToPaise(contractInr)
      if (paise < 100) return null
      return computeMilestonesSplit(paise)
    } catch {
      return null
    }
  }, [contractInr])

  if (loading) return <LoadingSkeleton rows={4} label="Loading client agreement" />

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

  async function handleMoveToConsultation() {
    if (!wedding) return
    setError('')
    setMessage('')
    try {
      setBusy(true)
      await updateEnquiry(wedding.id, { status: 'consultation' })
      await Promise.all([loadAll(), outlet?.reloadWedding()])
      setMessage('Stage moved to Consultation.')
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to update stage.')
    } finally {
      setBusy(false)
    }
  }

  async function handleIssue(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!wedding) return
    setError('')
    setMessage('')
    try {
      const contractPaise = parseRupeesToPaise(contractInr)
      if (contractPaise < 100) {
        throw new AppError('VALIDATION', 'Contract amount must be at least ₹1.')
      }
      if (contractPaise > wedding.budget_paise) {
        throw new AppError(
          'VALIDATION',
          `Contract amount cannot exceed wedding budget (${formatINR(wedding.budget_paise)}).`,
        )
      }
      const cleanTerms = terms.trim()
      if (!cleanTerms) {
        throw new AppError('VALIDATION', 'Enter the agreement terms.')
      }

      setBusy(true)
      if (wedding.status === 'consultation') {
        await updateEnquiry(wedding.id, { status: 'proposal' })
      }
      const res = await issueAgreement(wedding.id, {
        contract_paise: contractPaise,
        terms: cleanTerms,
      })
      setIssuedToken(res.token)
      await Promise.all([loadAll(), outlet?.reloadWedding()])
      setMessage('Agreement issued. Share the signing link with the client.')
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to issue agreement.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRotateToken() {
    if (!wedding || !agreement) return
    setError('')
    setMessage('')
    try {
      setBusy(true)
      if (wedding.status === 'consultation') {
        await updateEnquiry(wedding.id, { status: 'proposal' })
      }
      const baseTerms = stripStoredContractSuffix(agreement.terms)
      const res = await issueAgreement(wedding.id, {
        contract_paise: agreement.contract_paise,
        terms: baseTerms,
      })
      setIssuedToken(res.token)
      await Promise.all([loadAll(), outlet?.reloadWedding()])
      setMessage('Issued a fresh 7-day signing link. Previous link is now invalidated.')
    } catch (err) {
      setError(err instanceof AppError ? err.message : 'Unable to rotate signing link.')
    } finally {
      setBusy(false)
    }
  }

  function handleDownloadReceipt() {
    if (!agreement?.signed_copy || !wedding) return
    const header = `Seven Knot — Electronic Agreement Acceptance\nCouple: ${wedding.couple_name}\n\n`
    const blob = new Blob([header + agreement.signed_copy], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `seven-knot-agreement-${wedding.id.slice(0, 8)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  const signPath = issuedToken ? `/sign/${issuedToken}` : ''
  const signUrl = issuedToken ? `${window.location.origin}${signPath}` : ''

  return (
    <section className="space-y-5">
      {!agreement && wedding.status === 'enquiry' && (
        <Card className="space-y-3">
          <CardHeader
            title="Consultation required first"
            subtitle="Move this wedding from Enquiry to Consultation or Proposal before issuing the client agreement."
          />
          <div>
            <Button disabled={busy} onClick={() => void handleMoveToConsultation()}>
              Move to consultation
            </Button>
          </div>
        </Card>
      )}

      {!agreement && (wedding.status === 'consultation' || wedding.status === 'proposal') && (
        <Card>
          <form className="grid gap-4" onSubmit={handleIssue}>
            <CardHeader
              title="Prepare & Issue Client Agreement"
              subtitle={`Budget ceiling: ${formatINR(wedding.budget_paise)}. Once issued, couple details, dates, package, and budget are frozen.`}
            />

            <Field label="Contract value (₹ INR) *">
              <Input
                required
                value={contractInr}
                onChange={(e) => setContractInr(e.target.value)}
                placeholder="e.g. 24000000"
              />
            </Field>

            {previewSplit && (
              <div className="grid gap-3 sm:grid-cols-3 text-sm">
                <div className="rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] p-3">
                  <div className="text-xs text-[#615349]">30% Booking deposit</div>
                  <strong className="mt-1 block text-[#29211C] tabular-nums">
                    {formatINR(previewSplit.booking)}
                  </strong>
                </div>
                <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
                  <div className="text-xs text-[#615349]">50% Advance</div>
                  <strong className="mt-1 block text-[#29211C] tabular-nums">
                    {formatINR(previewSplit.advance)}
                  </strong>
                </div>
                <div className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-3">
                  <div className="text-xs text-[#615349]">20% Final settlement</div>
                  <strong className="mt-1 block text-[#29211C] tabular-nums">
                    {formatINR(previewSplit.final)}
                  </strong>
                </div>
              </div>
            )}

            <Field label="Agreement terms *">
              <Textarea required rows={7} value={terms} onChange={(e) => setTerms(e.target.value)} />
            </Field>

            <div>
              <Button type="submit" disabled={busy}>
                <FileSignature size={16} /> {busy ? 'Issuing agreement…' : 'Issue signing link'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {agreement && !agreement.signed_at && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-editorial text-xl font-semibold">Awaiting client acceptance</h2>
              <Badge tone="warning">Unsigned</Badge>
            </div>
            <strong className="text-lg text-[#29211C] tabular-nums">
              {formatINR(agreement.contract_paise)}
            </strong>
          </div>
          <p className="text-xs text-[#615349]">
            Issued: {formatDateTimeIST(agreement.issued_at)} · Expires: {formatDateTimeIST(agreement.expires_at)}
          </p>
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 font-sans text-sm leading-relaxed text-[#29211C]">
            {agreement.terms}
          </pre>

          {issuedToken ? (
            <div className="space-y-3 rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] p-4">
              <p className="text-sm font-semibold text-[#29211C]">Public signing link (valid 7 days):</p>
              <p className="break-all text-xs text-[#615349]">
                <code>{signUrl}</code>
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  to={signPath}
                  className="inline-flex min-h-[38px] items-center rounded-[10px] bg-[#6F4E37] px-4 py-2 text-xs font-medium text-white no-underline hover:bg-[#5A3E2B]"
                >
                  Open signing page →
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(signUrl)
                      setMessage('Signing link copied to clipboard.')
                    } catch {
                      setMessage(`Copy this link: ${signUrl}`)
                    }
                  }}
                >
                  <Copy size={14} /> Copy signing link
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4">
              <p className="text-xs text-[#615349]">
                Only the SHA-256 token hash is stored in the database. Rotate the link to generate a fresh shareable URL.
              </p>
              <Button variant="secondary" disabled={busy} onClick={() => void handleRotateToken()}>
                <RefreshCw size={15} /> {busy ? 'Generating…' : 'Rotate signing link'}
              </Button>
            </div>
          )}
        </Card>
      )}

      {agreement && agreement.signed_at && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-editorial text-xl font-semibold">Signed Agreement Receipt</h2>
              <Badge tone="mocha">Accepted electronically</Badge>
            </div>
            <strong className="text-lg text-[#29211C] tabular-nums">
              {formatINR(agreement.contract_paise)}
            </strong>
          </div>
          <p className="text-sm text-[#29211C]">
            Electronic acceptance recorded by <strong>{agreement.signer_name}</strong> on{' '}
            {formatDateTimeIST(agreement.signed_at)}.
          </p>
          <p className="text-xs text-[#615349]">
            Typed electronic acceptance record for Seven Knot agency workflow (not a certified digital signature service).
          </p>
          <pre className="whitespace-pre-wrap rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 font-sans text-sm leading-relaxed text-[#29211C]">
            {agreement.signed_copy}
          </pre>
          <div className="flex flex-wrap items-center gap-3 no-print">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={15} /> Print receipt
            </Button>
            <Button variant="lavender" onClick={handleDownloadReceipt}>
              <Download size={15} /> Download text receipt
            </Button>
            {wedding.status === 'proposal' && (
              <Link
                to={`/weddings/${wedding.id}`}
                className="text-sm font-semibold text-[#6F4E37] no-underline hover:underline"
              >
                Proceed to booking confirmation →
              </Link>
            )}
          </div>
        </Card>
      )}

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}
      {message && <AlertBanner tone="success">{message}</AlertBanner>}
    </section>
  )
}
