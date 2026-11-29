import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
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
  const pkgLabel = w.package === 'full_service' ? 'Full-service wedding planning & execution' : 'Day-of coordination'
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

  if (loading) {
    return (
      <section className="card">
        <p>Loading client agreement…</p>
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
      // Advance consultation -> proposal before issuing so client signature unlocks confirmation directly.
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
    const blob = new Blob([agreement.signed_copy], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `knotos-agreement-${wedding.id.slice(0, 8)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  const signPath = issuedToken ? `/sign/${issuedToken}` : ''
  const signUrl = issuedToken ? `${window.location.origin}${signPath}` : ''

  return (
    <section className="space-y-5">
      <h1>Client agreement</h1>

      {!agreement && wedding.status === 'enquiry' && (
        <div className="card space-y-3">
          <h2>Consultation required first</h2>
          <p className="text-sm">
            Move this wedding from Enquiry to Consultation (or Proposal) before issuing the client agreement.
          </p>
          <button type="button" disabled={busy} onClick={() => void handleMoveToConsultation()}>
            Move to consultation
          </button>
        </div>
      )}

      {!agreement && (wedding.status === 'consultation' || wedding.status === 'proposal') && (
        <form className="card grid gap-4" onSubmit={handleIssue}>
          <h2>Prepare and issue agreement</h2>
          <p className="text-sm opacity-80">
            Budget ceiling: <strong>{formatINR(wedding.budget_paise)}</strong>. Once issued, couple details, dates,
            package, and budget are frozen.
          </p>

          <label>
            Contract value (₹ INR) *
            <input
              required
              value={contractInr}
              onChange={(e) => setContractInr(e.target.value)}
              placeholder="e.g. 24000000"
            />
          </label>

          {previewSplit && (
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div className="rounded border p-3">
                <div className="opacity-70">30% Booking deposit</div>
                <strong>{formatINR(previewSplit.booking)}</strong>
              </div>
              <div className="rounded border p-3">
                <div className="opacity-70">50% Advance</div>
                <strong>{formatINR(previewSplit.advance)}</strong>
              </div>
              <div className="rounded border p-3">
                <div className="opacity-70">20% Final settlement</div>
                <strong>{formatINR(previewSplit.final)}</strong>
              </div>
            </div>
          )}

          <label>
            Agreement terms *
            <textarea
              required
              rows={7}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
            />
          </label>

          <div>
            <button type="submit" disabled={busy}>
              {busy ? 'Issuing agreement…' : 'Issue signing link'}
            </button>
          </div>
        </form>
      )}

      {agreement && !agreement.signed_at && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Awaiting client acceptance</h2>
            <span>{formatINR(agreement.contract_paise)}</span>
          </div>
          <p className="text-xs opacity-75">
            Issued: {formatDateTimeIST(agreement.issued_at)} · Expires: {formatDateTimeIST(agreement.expires_at)}
          </p>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed rounded border p-4 bg-white">
            {agreement.terms}
          </pre>

          {issuedToken ? (
            <div className="space-y-3 rounded border p-4 bg-emerald-50/50">
              <p className="text-sm font-medium">Public signing link (valid 7 days):</p>
              <p className="break-all text-xs">
                <code>{signUrl}</code>
              </p>
              <div className="flex flex-wrap gap-3">
                <Link to={signPath}>Open signing page →</Link>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(signUrl)
                      setMessage('Signing link copied to clipboard.')
                    } catch {
                      setMessage(`Copy this link: ${signUrl}`)
                    }
                  }}
                >
                  Copy signing link
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs opacity-75">
                Only the SHA-256 token hash is stored in the database. Rotate the link to generate a new shareable URL.
              </p>
              <button type="button" disabled={busy} onClick={() => void handleRotateToken()}>
                {busy ? 'Generating…' : 'Rotate signing link'}
              </button>
            </div>
          )}
        </div>
      )}

      {agreement && agreement.signed_at && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Signed agreement receipt</h2>
            <strong>{formatINR(agreement.contract_paise)}</strong>
          </div>
          <p className="text-sm">
            Electronic acceptance recorded by <strong>{agreement.signer_name}</strong> on{' '}
            {formatDateTimeIST(agreement.signed_at)}.
          </p>
          <p className="text-xs opacity-70">
            Typed electronic acceptance record for agency workflow (not a certified digital signature service).
          </p>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed rounded border p-4 bg-white">
            {agreement.signed_copy}
          </pre>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => window.print()}>
              Print receipt
            </button>
            <button type="button" onClick={handleDownloadReceipt}>
              Download text receipt
            </button>
            {wedding.status === 'proposal' && (
              <Link to={`/weddings/${wedding.id}`}>Proceed to booking confirmation →</Link>
            )}
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
    </section>
  )
}
