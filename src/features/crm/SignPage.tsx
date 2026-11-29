import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarHeart, CheckCircle2 } from 'lucide-react'
import { AlertBanner, Button, Card, ErrorState, Field, Input, LoadingSkeleton } from '../../components/ui'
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
          ? 'This agreement link is invalid or has expired. Ask your Seven Knot planner for a new link.'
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

  return (
    <main className="min-h-screen bg-[#FAF9F7] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-col items-center text-center">
          <img
            src="/assets/seven-knot-logo.png"
            alt="Seven Knot"
            className="h-16 w-auto rounded-2xl border border-[#E5E4E2] bg-white p-2 shadow-xs"
          />
          <p className="font-caps mt-2 text-sm tracking-[0.22em] text-[#6F4E37] uppercase">
            Seven Knot • Client Agreement Portal
          </p>
        </div>

        {loading && <LoadingSkeleton rows={4} label="Loading wedding agreement" />}

        {!loading && (loadError || !agreement) && (
          <ErrorState message={loadError || 'This link is invalid or expired.'} />
        )}

        {!loading && agreement && (
          <Card className="space-y-6 p-6 sm:p-8">
            <header className="space-y-2 border-b border-[#E5E4E2] pb-4">
              <h1 className="font-editorial text-3xl font-semibold text-[#29211C]">
                {agreement.couple_name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#615349]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarHeart size={15} className="text-[#6F4E37]" />
                  {formatDateIST(agreement.start_date)} – {formatDateIST(agreement.end_date)}
                </span>
                <strong className="text-[#29211C] tabular-nums">
                  {formatINR(agreement.contract_paise)}
                </strong>
              </div>
            </header>

            <section className="space-y-2">
              <h2 className="font-editorial text-lg font-semibold text-[#29211C]">Agreement Terms</h2>
              <pre className="whitespace-pre-wrap rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4 font-sans text-sm leading-relaxed text-[#29211C]">
                {agreement.terms}
              </pre>
            </section>

            {agreement.signed_at ? (
              <section
                role="status"
                className="space-y-2 rounded-2xl border border-[#D6CBE8] bg-[#F4F1F9] p-5"
              >
                <div className="flex items-center gap-2 font-editorial text-lg font-semibold text-[#29211C]">
                  <CheckCircle2 size={20} className="text-[#6F4E37]" />
                  Electronic acceptance recorded
                </div>
                <p className="text-sm text-[#29211C]">
                  {acceptedSigner ? `Accepted by ${acceptedSigner} on ` : 'Accepted on '}
                  {formatDateTimeIST(agreement.signed_at)}.
                </p>
                <p className="text-xs text-[#615349]">
                  Your Seven Knot planning team will confirm your booking upon verifying the 30% booking deposit.
                </p>
              </section>
            ) : (
              <form className="grid gap-4 border-t border-[#E5E4E2] pt-5" onSubmit={handleAccept}>
                <Field label="Signer’s full name *">
                  <Input
                    required
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Type your full name"
                  />
                </Field>

                <label className="flex items-start gap-2.5 text-sm text-[#29211C]">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#6F4E37]"
                  />
                  <span>
                    I have reviewed the scope and payment terms above and provide my typed electronic acceptance.
                  </span>
                </label>

                {submitError && <AlertBanner tone="danger">{submitError}</AlertBanner>}

                <Button type="submit" size="lg" disabled={submitting} className="w-full">
                  {submitting ? 'Recording acceptance…' : 'Accept agreement electronically'}
                </Button>
              </form>
            )}
          </Card>
        )}
      </div>
    </main>
  )
}
