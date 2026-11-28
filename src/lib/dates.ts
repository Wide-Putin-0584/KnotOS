import type { ISODate, ISODateTime } from '../types/domain'

export const IST_TIMEZONE = 'Asia/Kolkata'

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const istReadableDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const istDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

const istPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function todayIST(): ISODate {
  return istDateFormatter.format(new Date())
}

export function addDaysISODate(isoDate: ISODate, days: number): ISODate {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

export function formatDateIST(isoDate: ISODate | null | undefined): string {
  if (!isoDate) return '—'
  const dt = new Date(`${isoDate}T12:00:00+05:30`)
  if (Number.isNaN(dt.getTime())) return isoDate
  return istReadableDateFormatter.format(dt)
}

export function formatDateTimeIST(isoDateTime: ISODateTime | null | undefined): string {
  if (!isoDateTime) return '—'
  const dt = new Date(isoDateTime)
  if (Number.isNaN(dt.getTime())) return isoDateTime
  return `${istDateTimeFormatter.format(dt)} IST`
}

export function toDatetimeLocalIST(isoDateTime: ISODateTime | null | undefined): string {
  if (!isoDateTime) return ''
  const dt = new Date(isoDateTime)
  if (Number.isNaN(dt.getTime())) return ''
  const parts = Object.fromEntries(
    istPartsFormatter.formatToParts(dt).map((p) => [p.type, p.value]),
  )
  const hour = parts.hour === '24' ? '00' : parts.hour
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`
}

export function fromDatetimeLocalIST(localValue: string): ISODateTime | null {
  const trimmed = localValue.trim()
  if (!trimmed) return null
  const normalized = trimmed.length === 16 ? `${trimmed}:00+05:30` : `${trimmed}+05:30`
  const dt = new Date(normalized)
  if (Number.isNaN(dt.getTime())) return null
  return dt.toISOString()
}

export function nowDatetimeLocalIST(): string {
  return toDatetimeLocalIST(new Date().toISOString())
}
