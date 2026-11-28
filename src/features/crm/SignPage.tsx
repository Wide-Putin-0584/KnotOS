import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { formatDateIST, formatDateTimeIST } from '../../lib/dates'
import { AppError } from '../../lib/errors'
import { formatINR } from '../../lib/money'
import type { AgreementPublic } from '../../types/domain'
import { getPublicAgreement, signAgreement } from './service'

export default function SignPage() {
  const { token } = useParams()
  const [agreement, setAgreement] = useState<AgreementPublic | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [signerName, setSignerName] = useState('')
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [acceptedSigner, setAcceptedSigner] = useState('')

  const loadAgreement = useCallback(async () => {
    if (!token) {
      setLoadError('Missing agreement token.')
      setLoading(false)
      return
    }
    try {
      setLoadError('')
      const data = await getPublicAgreement(token)
      setAgreement(data)
    } catch (err) {
      setAgreement(null)
      setLoadError(
        err instanceof AppError && err.code === 'NOT_FOUND'
          ? 'This agreement link is invalid or has expired. Ask your wedding planner for a new link.'
          : err instanceof AppError
            ? err.message
            : 'Unable to load agreement.',
      )
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadAgreement()
  }, [loadAgreement])

  async function handleAccept(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!token) return
    setSubmitError('')

    const cleanName = signerName.trim()
    if (!cleanName) {
      setSubmitError('Enter your full name to record acceptance.')
      return
    }
    if (!consent) {
      setSubmitError('Confirm that you accept the agreement terms electronically.')
      return
    }

    try {
      setSubmitting(true)
      const res = await signAgreement(token, cleanName, true)
      setAcceptedSigner(cleanName)
      setAgreement((prev) => (prev ? { ...prev, signed_at: res.signed_at } : prev))
    } catch (err) {
      setSubmitError(err instanceof AppError ? err.message : 'Unable to record signature.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="card mx-auto my-8 max-w-xl p-6">
        <p>Loading wedding agreement…</p>
      </main>
    )
  }

  if (loadError || !agreement) {
    return (
      <main className="card mx-auto my-8 max-w-xl p-6 space-y-3">
        <h1>Agreement unavailable</h1>
        <p role="alert">{loadError || 'This link is invalid or expired.'}</p>
      </main>
    )
  }

  return (
    <main className="card mx-auto my-8 max-w-xl p-6 space-y-5">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-widest opacity-70">The Royal Knot · KnotOS</p>
        <h1>{agreement.couple_name}</h1>
        <p className="text-sm">
          {formatDateIST(agreement.start_date)} – {formatDateIST(agreement.end_date)} ·{' '}
          <strong>{formatINR(agreement.contract_paise)}</strong>
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-base">Agreement terms</h2>
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed rounded border p-4 bg-white">
          {agreement.terms}
        </pre>
      </section>

      {agreement.signed_at ? (
        <section role="status" className="rounded border border-emerald-700/30 bg-emerald-50 p-4 space-y-2">
          <h2>Electronic acceptance recorded</h2>
          <p className="text-sm">
            {acceptedSigner ? `Accepted by ${acceptedSigner} on ` : 'Accepted on '}
            {formatDateTimeIST(agreement.signed_at)}.
          </p>
          <p className="text-xs opacity-75">
            Your planning team will confirm your booking upon verifying the 30% booking deposit.
          </p>
        </section>
      ) : (
        <form className="grid gap-4 border-t pt-4" onSubmit={handleAccept}>
          <label className="grid gap-1">
            Signer’s full name *
            <input
              required
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Type your full name"
            />
          </label>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1"
            />
            <span>
              I have reviewed the scope and payment terms above and provide my typed electronic acceptance.
            </span>
          </label>

          {submitError && (
            <p role="alert" className="text-sm text-red-700">
              {submitError}
            </p>
          )}

          <button type="submit" disabled={submitting} className="min-h-[44px]">
            {submitting ? 'Recording acceptance…' : 'Accept agreement electronically'}
          </button>
        </form>
      )}
    </main>
  )
}
