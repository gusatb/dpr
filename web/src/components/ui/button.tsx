import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const variants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500/60 disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'bg-emerald-600/90 text-white shadow hover:bg-emerald-500',
        ghost: 'text-zinc-200 hover:bg-white/5',
        outline: 'border border-zinc-700/80 text-zinc-200 hover:border-zinc-500',
        destructive: 'bg-red-600/90 text-white hover:bg-red-500',
        muted: 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700',
      },
      size: {
        default: 'h-9 px-4',
        sm: 'h-8 rounded-md px-2.5 text-xs',
        icon: 'h-9 w-9',
        lg: 'h-10 px-5',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof variants> & { asChild?: boolean }

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...p }, ref) => (
    <button ref={ref} type="button" className={cn(variants({ variant, size, className }))} {...p} />
  ),
)
Button.displayName = 'Button'
