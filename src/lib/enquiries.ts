import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

// The enquiries table isn't in the generated types yet, so talk to it untyped.
export const enquiriesDb = supabase as unknown as SupabaseClient

export type EnquiryStatus = 'new' | 'contacted' | 'converted' | 'unsuccessful'

export interface Enquiry {
  id: string
  name: string
  phone: string
  email: string
  suburb: string
  service: string
  message: string
  source: string
  status: EnquiryStatus
  customer_id: string | null
  lost_reason: string | null
  contacted_at: string | null
  created_at: string
}

export const STATUS_ORDER: EnquiryStatus[] = ['new', 'contacted', 'converted', 'unsuccessful']

export const STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  converted: 'Converted',
  unsuccessful: 'Unsuccessful',
}

export const STATUS_BADGE: Record<EnquiryStatus, 'info' | 'purple' | 'success' | 'default'> = {
  new: 'info',
  contacted: 'purple',
  converted: 'success',
  unsuccessful: 'default',
}

/** Chart colours, same hsl style the other reports use. */
export const STATUS_COLOR: Record<EnquiryStatus, string> = {
  new: 'hsl(221 83% 53%)',
  contacted: 'hsl(262 83% 58%)',
  converted: 'hsl(142 71% 38%)',
  unsuccessful: 'hsl(215 16% 60%)',
}

export const LOST_REASONS = [
  'Too expensive',
  'Went with someone else',
  'No response from customer',
  'Outside our service area',
  'Not work we do',
  'Not genuine / spam',
  'Other',
]

export const isOpen = (s: EnquiryStatus) => s === 'new' || s === 'contacted'

// Rows saved before the status rename may still say "dismissed" — treat those as unsuccessful.
function normalise(row: Record<string, unknown>): Enquiry {
  const r = row as unknown as Omit<Enquiry, 'status'> & { status: string }
  return {
    ...r,
    status: (r.status === 'dismissed' ? 'unsuccessful' : r.status) as EnquiryStatus,
    lost_reason: r.lost_reason ?? null,
    contacted_at: r.contacted_at ?? null,
  }
}

export async function fetchEnquiries(businessId: string): Promise<Enquiry[]> {
  const { data, error } = await enquiriesDb
    .from('enquiries')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) throw new Error(error.message)
  return (data ?? []).map(normalise)
}

/** Moves an enquiry to a new status. Clears the lost reason unless it's unsuccessful; stamps first-contact time. */
export async function setEnquiryStatus(
  e: Enquiry,
  status: EnquiryStatus,
  opts: { reason?: string | null; customerId?: string } = {},
): Promise<Partial<Enquiry>> {
  const patch: Partial<Enquiry> = {
    status,
    lost_reason: status === 'unsuccessful' ? opts.reason || null : null,
  }
  if ((status === 'contacted' || status === 'converted') && !e.contacted_at) {
    patch.contacted_at = new Date().toISOString()
  }
  if (opts.customerId) patch.customer_id = opts.customerId
  const { error } = await enquiriesDb.from('enquiries').update(patch).eq('id', e.id)
  if (error) throw new Error(error.message)
  return patch
}

export async function deleteEnquiry(id: string): Promise<void> {
  // select() so we can tell if security rules silently blocked the delete (0 rows back).
  const { data, error } = await enquiriesDb.from('enquiries').delete().eq('id', id).select('id')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error("That enquiry couldn't be deleted (no permission).")
}
