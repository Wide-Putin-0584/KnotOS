import type { Paise } from '../types/domain'
import { AppError } from './errors'

export const MAX_PAISE = 1_000_000_000_000

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

export function formatINR(paise: Paise): string {
  if (!Number.isSafeInteger(paise)) return '—'
  const rupees = paise / 100
  return paise % 100 === 0 ? inrWholeFormatter.format(rupees) : inrFormatter.format(rupees)
}

/**
 * Parse a decimal INR string (e.g. "24000000", "2,40,00,000.50") to integer paise
 * using exact string arithmetic without floating-point rounding errors.
 */
export function parseRupeesToPaise(raw: string): Paise {
  const cleaned = raw.replace(/[\s,₹]/g, '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new AppError('VALIDATION', 'Enter a valid non-negative INR amount with at most 2 decimal places.')
  }
  const [wholePart, fracPart = ''] = cleaned.split('.')
  const paiseStr = wholePart + fracPart.padEnd(2, '0')
  const paise = Number(paiseStr)
  if (!Number.isSafeInteger(paise) || paise < 0 || paise > MAX_PAISE) {
    throw new AppError('VALIDATION', 'Amount must be a safe integer up to ₹10,00,00,00,000.')
  }
  return paise
}

export function paiseToRupeesInput(paise: Paise): string {
  if (!Number.isSafeInteger(paise) || paise < 0) return ''
  const whole = Math.floor(paise / 100)
  const rem = paise % 100
  if (rem === 0) return String(whole)
  return `${whole}.${String(rem).padStart(2, '0').replace(/0$/, '')}`
}

export function computeMilestonesSplit(contractPaise: Paise): {
  booking: Paise
  advance: Paise
  final: Paise
} {
  if (!Number.isSafeInteger(contractPaise) || contractPaise < 100) {
    throw new AppError('VALIDATION', 'Contract value must be at least ₹1 (100 paise).')
  }
  const booking = Math.floor((contractPaise * 30) / 100)
  const advance = Math.floor((contractPaise * 50) / 100)
  const final = contractPaise - booking - advance
  return { booking, advance, final }
}
