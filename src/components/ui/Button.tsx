import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'lavender' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#6F4E37] text-white border border-[#6F4E37] hover:bg-[#5A3E2B] shadow-xs',
  secondary:
    'bg-white text-[#29211C] border border-[#E5E4E2] hover:bg-[#FAF9F7] hover:border-[#6F4E37]/40',
  lavender:
    'bg-[#E6E0F0] text-[#29211C] border border-[#D6CBE8] hover:bg-[#D6CBE8]',
  ghost:
    'bg-transparent text-[#615349] border border-transparent hover:bg-[#E6E0F0]/50 hover:text-[#29211C]',
  danger:
    'bg-[#FDF0F0] text-[#A62626] border border-[#A62626]/30 hover:bg-[#A62626] hover:text-white',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[40px] sm:min-h-[40px] px-4 py-2 text-sm',
  lg: 'min-h-[44px] px-5 py-2.5 text-sm',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
