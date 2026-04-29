import * as React from 'react'
import * as Radix from '@radix-ui/react-slider'
import { cn } from '@/lib/utils'

const Slider = React.forwardRef<React.ElementRef<typeof Radix.Root>, React.ComponentPropsWithoutRef<typeof Radix.Root>>(
  ({ className, ...p }, ref) => (
    <Radix.Root
      ref={ref}
      className={cn('relative flex w-full touch-none select-none items-center', className)}
      {...p}
    >
      <Radix.Track className="relative h-1.5 w-full grow cursor-pointer overflow-hidden rounded-full bg-zinc-800">
        <Radix.Range className="absolute h-full bg-emerald-500/80" />
      </Radix.Track>
      <Radix.Thumb className="block h-4 w-4 cursor-grab rounded-full border border-zinc-600 bg-zinc-200 shadow focus:outline focus:outline-2 focus:outline-emerald-500/50" />
    </Radix.Root>
  ),
)
Slider.displayName = 'Slider'

/**
 * Two-thumb range, values sorted ascending. Used for in/out on the replay buffer.
 */
const RangeSlider = React.forwardRef<
  React.ElementRef<typeof Radix.Root>,
  React.ComponentPropsWithoutRef<typeof Radix.Root>
>(({ className, ...p }, ref) => (
  <Radix.Root
    ref={ref}
    className={cn('relative flex w-full touch-none select-none items-center', className)}
    {...p}
  >
    <Radix.Track className="relative h-1.5 w-full grow cursor-pointer overflow-hidden rounded-full bg-zinc-800">
      <Radix.Range className="absolute h-full bg-emerald-500/50" />
    </Radix.Track>
    <Radix.Thumb className="block h-4 w-4 cursor-grab rounded-full border-2 border-emerald-500/60 bg-zinc-900" />
    <Radix.Thumb className="block h-4 w-4 cursor-grab rounded-full border-2 border-zinc-200 bg-zinc-900" />
  </Radix.Root>
))
RangeSlider.displayName = 'RangeSlider'

export { Slider, RangeSlider, Radix }
