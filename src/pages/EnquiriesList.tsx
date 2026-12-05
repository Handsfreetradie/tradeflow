import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Inbox, Loader2, Mail, MapPin, Phone } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { supabase } from '@/lib/supabase'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { useCustomersStore } from '@/lib/store/customers-store'
import { formatDate } from '@/lib/utils'

// The enquiries table isn't in the generated types yet, so talk to it untyped.
const db = supabase as unknown as SupabaseClient

type Status = 'new' | 'contacted' | 'converted' | 'dismissed'

interface Enquiry {
  id: string
  name: string
  phone: string
  email: string
  suburb: string
  service: string
  message: string
  source: string
  status: Status
  customer_id: string | null
  created_at: string
}

const FILTERS: { key: Status | 'open'; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'converted', label: 'Converted' },
  { key: 'dismissed', label: 'Dismissed' },
]

const STATUS_LABEL: Record<Status, string> = {
  new: 'New',
  contacted: 'Contacted',
  converted: 'Converted',
  dismissed: 'Dismissed',
}

export default function EnquiriesList() {
  const navigate = useNavigate()
  const { activeBusinessId } = useActiveBusiness()
  const { customers, addCustomer } = useCustomersStore()
  const [rows, setRows] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Status | 'open'>('open')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!activeBusinessId) return
    const { data, error } = await db
      .from('enquiries')
      .select('*')
      .eq('business_id', activeBusinessId)
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) toast.error(`Couldn't load enquiries: ${error.message}`)
    else setRows((data ?? []) as Enquiry[])
    setLoading(false)
  }, [activeBusinessId])

  useEffect(() => {
    void load()
  }, [load])

  const setStatus = async (id: string, status: Status, extra: Record<string, unknown> = {}) => {
    const { error } = await db.from('enquiries').update({ status, ...extra }).eq('id', id)
    if (error) throw new Error(error.message)
    setRows((r) => r.map((x) => (x.id === id ? { ...x, status, ...(extra as Partial<Enquiry>) } : x)))
  }

  const mark = async (e: Enquiry, status: Status) => {
    setBusyId(e.id)
    try {
      await setStatus(e.id, status)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update that enquiry")
    } finally {
      setBusyId(null)
    }
  }

  // Reuse an existing customer with the same email or phone, otherwise create one, then jump to a new quote/job.
  const convert = async (e: Enquiry, to: 'quote' | 'job') => {
    setBusyId(e.id)
    try {
      const digits = (s: string) => s.replace(/\D/g, '')
      const existing = customers.find(
        (c) =>
          (e.email && c.email.toLowerCase() === e.email.toLowerCase()) ||
          (digits(e.phone) && digits(c.phone) === digits(e.phone)),
      )
      const customer =
        existing ??
        (await addCustomer({
          name: e.name,
          email: e.email,
          phone: e.phone,
          address: e.suburb,
        }))
      await setStatus(e.id, 'converted', { customer_id: customer.id })
      navigate(to === 'quote' ? `/quotes/new?customerId=${customer.id}` : `/jobs/new?customerId=${customer.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't convert that enquiry")
      setBusyId(null)
    }
  }

  const shown = rows.filter((r) => (filter === 'open' ? r.status === 'new' || r.status === 'contacted' : r.status === filter))
  const openCount = rows.filter((r) => r.status === 'new' || r.status === 'contacted').length

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Enquiries</h1>
        <p className="text-sm text-muted-foreground">Quote requests from your website. {openCount} open.</p>
      </div>

      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <Button key={f.key} size="sm" variant={filter === f.key ? 'primary' : 'secondary'} onClick={() => setFilter(f.key)}>
            {f.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState icon={Inbox} title="Nothing here" description="New website quote requests will show up here." />
        </Card>
      ) : (
        <div className="space-y-3">
          {shown.map((e) => (
            <Card key={e.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{e.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(e.created_at)} · {e.service || 'General'} · {STATUS_LABEL[e.status]}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  {e.phone && (
                    <a className="inline-flex items-center gap-1.5 text-primary" href={`tel:${e.phone.replace(/[^\d+]/g, '')}`}>
                      <Phone className="size-3.5" /> {e.phone}
                    </a>
                  )}
                  {e.email && (
                    <a className="inline-flex items-center gap-1.5 text-primary" href={`mailto:${e.email}`}>
                      <Mail className="size-3.5" /> {e.email}
                    </a>
                  )}
                  {e.suburb && (
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <MapPin className="size-3.5" /> {e.suburb}
                    </span>
                  )}
                </div>

                <p className="whitespace-pre-wrap text-sm">{e.message}</p>

                {(e.status === 'new' || e.status === 'contacted') && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" disabled={busyId === e.id} onClick={() => convert(e, 'quote')}>
                      Create customer &amp; quote
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busyId === e.id} onClick={() => convert(e, 'job')}>
                      Create customer &amp; job
                    </Button>
                    {e.status === 'new' && (
                      <Button size="sm" variant="ghost" disabled={busyId === e.id} onClick={() => mark(e, 'contacted')}>
                        Mark contacted
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" disabled={busyId === e.id} onClick={() => mark(e, 'dismissed')}>
                      Dismiss
                    </Button>
                  </div>
                )}
                {e.status === 'dismissed' && (
                  <Button size="sm" variant="ghost" disabled={busyId === e.id} onClick={() => mark(e, 'new')}>
                    Restore
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
