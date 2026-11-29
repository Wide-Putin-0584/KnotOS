import { supabase } from './supabase'

export type ErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'CONFLICT'
  | 'NOT_READY'
  | 'DUPLICATE_REFERENCE'
  | 'NOT_CONFIGURED'
  | 'INVARIANT'
  | 'UNKNOWN'

export class AppError extends Error {
  readonly code: ErrorCode
  readonly detail?: string

  constructor(code: ErrorCode, message: string, detail?: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.detail = detail
  }
}

interface SupabaseErrorShape {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
}

function extractRpcCode(message: string): ErrorCode | null {
  const upper = message.trim().toUpperCase()
  const codes: ErrorCode[] = [
    'DUPLICATE_REFERENCE',
    'NOT_FOUND',
    'FORBIDDEN',
    'VALIDATION',
    'CONFLICT',
    'NOT_READY',
    'INVARIANT',
  ]
  for (const code of codes) {
    if (upper.startsWith(code)) return code
  }
  return null
}

function stripRpcPrefix(message: string): string {
  return message.replace(/^[A-Z_]+:\s*/, '').trim()
}

export function mapSupabaseError(error: unknown, fallbackMessage = 'Operation failed.'): AppError {
  if (error instanceof AppError) return error

  const errObj = (typeof error === 'object' && error !== null ? error : {}) as SupabaseErrorShape
  const rawMessage = typeof errObj.message === 'string' && errObj.message.trim()
    ? errObj.message.trim()
    : error instanceof Error && error.message
      ? error.message
      : fallbackMessage

  const rpcCode = extractRpcCode(rawMessage)
  if (rpcCode) {
    const clean = stripRpcPrefix(rawMessage)
    switch (rpcCode) {
      case 'NOT_FOUND':
        return new AppError('NOT_FOUND', clean || 'Requested record was not found.', rawMessage)
      case 'FORBIDDEN':
        return new AppError('FORBIDDEN', clean || 'Staff access is required for this action.', rawMessage)
      case 'VALIDATION':
        return new AppError('VALIDATION', clean || 'Please check the submitted fields.', rawMessage)
      case 'CONFLICT':
        return new AppError('CONFLICT', clean || 'This action conflicts with the current record state.', rawMessage)
      case 'NOT_READY':
        return new AppError('NOT_READY', clean || 'Prerequisites for this action are not met yet.', rawMessage)
      case 'DUPLICATE_REFERENCE':
        return new AppError('DUPLICATE_REFERENCE', clean || 'This payment reference or idempotency key has already been used.', rawMessage)
      case 'INVARIANT':
        return new AppError('INVARIANT', clean || 'Unexpected database state encountered.', rawMessage)
    }
  }

  const pgCode = errObj.code
  if (pgCode === 'PGRST116') {
    return new AppError('NOT_FOUND', 'Requested record was not found.', rawMessage)
  }
  if (pgCode === '42501') {
    return new AppError('FORBIDDEN', 'You do not have permission to perform this action.', rawMessage)
  }
  if (pgCode === '23505') {
    const lower = `${rawMessage} ${errObj.details ?? ''}`.toLowerCase()
    if (lower.includes('reference') || lower.includes('idempotency')) {
      return new AppError('DUPLICATE_REFERENCE', 'This payment reference or idempotency key is already recorded.', rawMessage)
    }
    return new AppError('CONFLICT', 'A matching record already exists.', rawMessage)
  }
  if (pgCode === '23514' || pgCode === '23502' || pgCode === '22P02' || pgCode === '23503') {
    return new AppError('VALIDATION', 'Submitted values violate a required field or constraint.', rawMessage)
  }

  return new AppError('UNKNOWN', rawMessage || fallbackMessage, errObj.details ?? undefined)
}

export function requireSupabase() {
  if (!supabase) {
    throw new AppError(
      'NOT_CONFIGURED',
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.',
    )
  }
  return supabase
}

export function toSafeNumber(value: unknown, field = 'value'): number {
  const num = typeof value === 'number'
    ? value
    : typeof value === 'string' && /^-?\d+$/.test(value.trim())
      ? Number(value.trim())
      : NaN
  if (!Number.isSafeInteger(num)) {
    throw new AppError('INVARIANT', `Invalid integer value for ${field}.`)
  }
  return num
}
