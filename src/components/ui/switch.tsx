import * as SwitchPrimitive from '@radix-ui/react-switch'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-line bg-line transition-colors data-[state=checked]:border-protein data-[state=checked]:bg-protein',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-6 translate-x-1 rounded-full bg-elev shadow transition-transform data-[state=checked]:translate-x-7" />
    </SwitchPrimitive.Root>
  )
}
