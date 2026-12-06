import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Inbox, Loader2, Mail, MapPin, Phone, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { useCustomersStore } from '@/lib/store/customers-store'
import {
  LOST_REASONS,
  STATUS_BADGE,
  STATUS_LABEL,
  STATUS_ORDER,
  deleteEnquiry,
  fetchEnquiries,
  isOpen,
  setEnquiryStatus,
  type Enquiry,
  type EnquiryStatus,
} from '@/lib/enquiries'
import { formatDate } from '@/lib/utils'

type Filter = 'open' | 'converted' | 'unsuccessful' | 'all'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'converted', label: 'Converted' },
  { key: 'unsuccessful', label: 'Unsuccessful' },
  { key: 'all', label: 'All' },
]

const matches = (e: Enquiry, f: Filter) => (f === 'all' ? true : f === 'open' ? isOpen(e.status) : e.status === f)

export default function EnquiriesList() {
  const navigate = useNavigate()
  const { activeBusinessId } = useActiveBusiness()
  const { customers, addCustomer } = useCustomersStore()
  const [rows, setRows] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('open')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null)
  const [lostTarget, setLostTarget] = useState<Enquiry | null>(null)
  const [lostReason, setLostReason] = useState<string>('')

  const load = useCallback(async () => {
    if (!activeBusinessId) return
    try {
      setRows(await fetchEnquiries(activeBusinessId))
    } catch (err) {
      toast.error(`Couldn't load enquiries: ${err instanceof Error ? err.message : 'unknown error'}`)
    }
    setLoading(false)
  }, [activeBusinessId])

  useEffect(() => {
    void load()
  }, [load])

  const applyStatus = async (e: Enquiry, status: EnquiryStatus, opts: { reason?: string | null; customerId?: string } = {}) => {
    const patch = await setEnquiryStatus(e, status, opts)
    setRows((r) => r.map((x) => (x.id === e.id ? { ...x, ...patch } : x)))
  }

  const move = async (e: Enquiry, status: EnquiryStatus, reason?: string | null) => {
    setBusyId(e.id)
    try {
      await applyStatus(e, status, { reason })
      toast.success(`Moved to ${STATUS_LABEL[status]}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't update that enquiry")
    } finally {
      setBusyId(null)
    }
  }

  // Picking "Unsuccessful" asks for a reason first (so reports can show why jobs are lost); anything else moves straight away.
  const onPickStatus = (e: Enquiry, status: EnquiryStatus) => {
    if (status === e.status) return
    if (status === 'unsuccessful') {
      setLostReason('')
      setLostTarget(e)
    } else {
      void move(e, status)
    }
  }

  const confirmLost = async () => {
    if (!lostTarget) return
    const e = lostTarget
    setLostTarget(null)
    await move(e, 'unsuccessful', lostReason)
  }

  const remove = async () => {
    if (!deleteTarget) return
    const e = deleteTarget
    setBusyId(e.id)
    try {
      await deleteEnquiry(e.id)
      setRows((r) => r.filter((x) => x.id !== e.id))
      toast.success('Enquiry deleted')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't delete that enquiry")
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
      await applyStatus(e, 'converted', { customerId: customer.id })
      navigate(to === 'quote' ? `/quotes/new?customerId=${customer.id}` : `/jobs/new?customerId=${customer.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't convert that enquiry")
      setBusyId(null)
    }
  }

  const shown = rows.filter((r) => matches(r, filter))
  const countFor = (f: Filter) => rows.filter((r) => matches(r, f)).length

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Enquiries</h1>
        <p className="text-sm text-muted-foreground">
          Quote requests from your website. {countFor('open')} open. Win/loss numbers are under Reports.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.key} size="sm" variant={filter === f.key ? 'primary' : 'secondary'} onClick={() => setFilter(f.key)}>
            {f.label} <span className="opacity-70">{countFor(f.key)}</span>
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
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{e.name}</p>
                      <Badge variant={STATUS_BADGE[e.status]}>{STATUS_LABEL[e.status]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(e.created_at)} · {e.service || 'General'}
                      {e.status === 'unsuccessful' && e.lost_reason ? ` · ${e.lost_reason}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Select value={e.status} onValueChange={(v) => onPickStatus(e, v as EnquiryStatus)} disabled={busyId === e.id}>
                      <SelectTrigger className="h-8 w-40 text-xs" aria-label="Move enquiry to another status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_ORDER.map((s) => (
                          <SelectItem key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={busyId === e.id}
                      onClick={() => setDeleteTarget(e)}
                      aria-label="Delete enquiry"
                    >
                      <Trash2 />
                    </Button>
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

                {isOpen(e.status) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" disabled={busyId === e.id} onClick={() => convert(e, 'quote')}>
                      Create customer &amp; quote
                    </Button>
                    <Button size="sm" variant="secondary" disabled={busyId === e.id} onClick={() => convert(e, 'job')}>
                      Create customer &amp; job
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete the enquiry from ${deleteTarget?.name ?? ''}?`}
        description="This removes it for good and takes it out of your reports. It can't be undone. If it just didn't work out, move it to Unsuccessful instead."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={remove}
      />

      <Dialog open={!!lostTarget} onOpenChange={(open) => !open && setLostTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Mark as unsuccessful</DialogTitle>
            <DialogDescription>Why didn't it work out? This feeds the enquiry report. You can skip it.</DialogDescription>
          </DialogHeader>
          <Select value={lostReason} onValueChange={setLostReason}>
            <SelectTrigger>
              <SelectValue placeholder="Pick a reason (optional)" />
            </SelectTrigger>
            <SelectContent>
              {LOST_REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setLostTarget(null)}>
              Cancel
            </Button>
            <Button onClick={confirmLost}>Mark unsuccessful</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
