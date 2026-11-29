import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'

const CONTROL_BASE =
  'w-full rounded-[10px] border border-[#E5E4E2] bg-white px-3.5 py-2.5 text-sm text-[#29211C] placeholder:text-[#7D6E64]/70 transition-colors focus:border-[#6F4E37] focus:outline-none focus:ring-2 focus:ring-[#6F4E37]/15 disabled:bg-[#FAF9F7] disabled:opacity-60'

export function Field({
  label,
  hint,
  error,
  className = '',
  children,
}: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-[#29211C] ${className}`}>
      <span>{label}</span>
      {children}
      {hint && !error && <span className="text-xs font-normal text-[#615349]">{hint}</span>}
      {error && (
        <span role="alert" className="text-xs font-normal text-[#A62626]">
          {error}
        </span>
      )}
    </label>
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${CONTROL_BASE} min-h-[40px] ${className}`} {...props} />
}

export function Select({
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${CONTROL_BASE} min-h-[40px] ${className}`} {...props}>
      {children}
    </select>
  )
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${CONTROL_BASE} ${className}`} {...props} />
}
