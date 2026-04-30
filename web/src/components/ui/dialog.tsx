import * as React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

const Root = Dialog.Root
const Trigger = Dialog.Trigger
const Portal = Dialog.Portal

const Overlay = React.forwardRef<
  React.ElementRef<typeof Dialog.Overlay>,
  React.ComponentPropsWithoutRef<typeof Dialog.Overlay>
>(({ className, ...p }, ref) => (
  <Dialog.Overlay
    ref={ref}
    className={cn('fixed inset-0 z-50 bg-black/75 backdrop-blur-sm data-[state=open]:animate-in', className)}
    {...p}
  />
))
Overlay.displayName = 'DialogOverlay'

const Content = React.forwardRef<
  React.ElementRef<typeof Dialog.Content>,
  React.ComponentPropsWithoutRef<typeof Dialog.Content> & { title: string; description?: string; showClose?: boolean }
>(({ className, children, title, description, showClose = true, ...p }, ref) => (
  <Dialog.Portal>
    <Overlay />
    <Dialog.Content
      ref={ref}
      className={cn(
        'fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/[0.08] bg-zinc-950/95 p-6 shadow-2xl shadow-black/50 ring-1 ring-black/40 backdrop-blur-xl duration-200',
        className,
      )}
      {...p}
    >
      <div className="mb-1 flex items-start justify-between gap-2">
        <div>
          <Dialog.Title className="text-base font-medium text-zinc-100">{title}</Dialog.Title>
          {description && (
            <Dialog.Description className="mt-1 text-sm text-zinc-500">{description}</Dialog.Description>
          )}
        </div>
        {showClose && (
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </Dialog.Close>
        )}
      </div>
      {children}
    </Dialog.Content>
  </Dialog.Portal>
))
Content.displayName = 'DialogContent'

const Close = Dialog.Close

export { Root, Trigger, Content, Close, Portal }
