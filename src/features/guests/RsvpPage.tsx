import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarHeart, CheckCircle2, MapPin, Users } from 'lucide-react'
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  LoadingSkeleton,
  Select,
  Textarea,
} from '../../components/ui'
import { formatDateIST } from '../../lib/dates'
import type { GuestPublic } from '../../types/domain'
import { getPublicGuest, submitRsvp } from './service'

export default function RsvpPage() {
  const { token } = useParams()
  const [guest, setGuest] = useState<GuestPublic | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const [response, setResponse] = useState<'accepted' | 'declined'>('accepted')

  useEffect(() => {
    if (!token) return
    void getPublicGuest(token)
      .then((g) => {
        setGuest(g)
        setResponse(g.rsvp === 'declined' ? 'declined' : 'accepted')
      })
      .catch(() =>
        setError('This invitation is invalid or has expired. Please contact your Seven Knot planner.'),
      )
  }, [token])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!token) return
    const d = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await submitRsvp(token, {
        rsvp: response,
        attending_count: response === 'declined' ? 0 : Number(d.get('count')),
        meal_preference: String(d.get('diet') ?? ''),
      })
      setGuest(await getPublicGuest(token))
      setSuccess(true)
    } catch {
      setError('Unable to save. Check attendance is within your invitation and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#FAF9F7] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex flex-col items-center text-center">
          <img
            src="/assets/seven-knot-logo.png"
            alt="Seven Knot"
            className="h-16 w-auto rounded-2xl border border-[#E5E4E2] bg-white p-2 shadow-xs"
          />
          <p className="font-caps mt-2 text-sm tracking-[0.22em] text-[#6F4E37] uppercase">
            Seven Knot • Wedding Invitation
          </p>
        </div>

        {error && !guest && <ErrorState message={error} />}

        {!guest && !error && <LoadingSkeleton rows={4} label="Loading invitation" />}

        {guest && (
          <Card className="space-y-6 p-6 sm:p-8">
            <header className="space-y-2 border-b border-[#E5E4E2] pb-5 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-between">
                <Badge tone="lavender">Personal Invitation</Badge>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#615349]">
                  <Users size={13} className="text-[#6F4E37]" />
                  Party allowance: {guest.party_size}
                </span>
              </div>
              <h1 className="font-editorial pt-1 text-3xl font-semibold text-[#29211C] sm:text-4xl">
                {guest.couple_name}
              </h1>
              <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-[#615349] sm:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarHeart size={15} className="text-[#6F4E37]" />
                  {formatDateIST(guest.start_date)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={15} className="text-[#6F4E37]" />
                  {guest.venue}
                </span>
              </div>
            </header>

            <div className="rounded-xl border border-[#D6CBE8] bg-[#F4F1F9] px-4 py-3">
              <h2 className="font-editorial text-xl font-semibold text-[#29211C]">
                Welcome, {guest.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#615349]">
                Kindly confirm how many guests from your household will join us in celebrating.
              </p>
            </div>

            {error && <AlertBanner tone="danger">{error}</AlertBanner>}

            {success && (
              <AlertBanner tone="success">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#6F4E37]" />
                  <span>
                    Thank you. Your response is saved: <strong>{guest.rsvp}</strong>,{' '}
                    <strong>{guest.attending_count}</strong> attending.
                  </span>
                </div>
              </AlertBanner>
            )}

            <form className="space-y-4" onSubmit={submit}>
              <Field label="Your response">
                <Select
                  value={response}
                  onChange={(e) => {
                    setResponse(e.target.value as typeof response)
                    setSuccess(false)
                  }}
                >
                  <option value="accepted">Accept with pleasure</option>
                  <option value="declined">Regretfully decline</option>
                </Select>
              </Field>

              {response === 'accepted' && (
                <Field
                  label={`Number attending (maximum ${guest.party_size})`}
                  hint="Please keep attendance within your household's reserved seats."
                >
                  <Input
                    name="count"
                    type="number"
                    min={1}
                    max={guest.party_size}
                    defaultValue={guest.attending_count || guest.party_size}
                    required
                  />
                </Field>
              )}

              <Field label="Dietary requirements (optional)">
                <Textarea
                  name="diet"
                  rows={3}
                  placeholder="Share vegetarian, Jain, allergy, or accessibility notes…"
                />
              </Field>

              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy ? 'Saving…' : 'Save response'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </main>
  )
}
