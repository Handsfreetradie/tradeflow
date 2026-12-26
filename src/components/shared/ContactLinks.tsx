import type { ReactNode } from 'react'
import { Mail, MapPin, Phone } from 'lucide-react'
import { cn } from '@/lib/utils'

function ContactLink({ href, icon, children, className, external }: { href: string; icon: ReactNode; children: ReactNode; className?: string; external?: boolean }) {
  return (
    <a
      href={href}
      {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
      className={cn('flex w-fit max-w-full items-center gap-2 text-sm text-muted-foreground hover:text-primary hover:underline [&_svg]:size-3.5 [&_svg]:shrink-0', className)}
    >
      {icon}
      <span className="min-w-0 break-words">{children}</span>
    </a>
  )
}

/** Tap to call / email / open in maps. Each shows nothing when the detail is blank. */
export function PhoneLink({ phone, className }: { phone?: string; className?: string }) {
  if (!phone?.trim()) return null
  return <ContactLink href={`tel:${phone.replace(/[^\d+]/g, '')}`} icon={<Phone />} className={className}>{phone}</ContactLink>
}

export function EmailLink({ email, className }: { email?: string; className?: string }) {
  if (!email?.trim()) return null
  return <ContactLink href={`mailto:${email.trim()}`} icon={<Mail />} className={className}>{email}</ContactLink>
}

export function MapLink({ address, className }: { address?: string; className?: string }) {
  if (!address?.trim()) return null
  return <ContactLink external href={`https://maps.google.com/?q=${encodeURIComponent(address)}`} icon={<MapPin />} className={className}>{address}</ContactLink>
}
