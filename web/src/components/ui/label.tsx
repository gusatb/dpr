import * as React from 'react'
import { cn } from '@/lib/utils'

function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-sm font-medium text-zinc-200', className)} {...p} />
}

export { Label }
