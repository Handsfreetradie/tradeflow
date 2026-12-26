import * as React from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    // Prices and hours need cents: without step="any" the browser rejects 12.50, and phones hide the decimal point.
    {...(type === 'number' && { step: 'any', inputMode: 'decimal' as const, onWheel: (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur() })}
    className={cn(
      'flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-base shadow-subtle sm:text-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
))
Input.displayName = 'Input'

export { Input }
