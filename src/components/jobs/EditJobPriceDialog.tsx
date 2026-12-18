import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GstTypeSelect } from '@/components/shared/GstTypeSelect'
import { useBusinessSettings } from '@/lib/store/business-settings-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { formatMoney } from '@/lib/utils'
import type { GstType, Job } from '@/lib/demo-data'

interface Row {
  key: string
  description: string
  qty: string
  unitPrice: string
}

const toRows = (job: Job): Row[] =>
  job.lineItems.map((li) => ({ key: li.id, description: li.description, qty: String(li.qty), unitPrice: String(li.unitPrice) }))

/** Fix a job's price when it was entered wrong. Edits the scope-of-work lines; the contract value follows their total. */
export function EditJobPriceDialog({ job, open, onOpenChange }: { job: Job; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { updateJobPrice } = useJobsStore()
  const { settings: business } = useBusinessSettings()
  const [rows, setRows] = useState<Row[]>(() => toRows(job))
  const [directValue, setDirectValue] = useState(String(job.value))
  const [gstType, setGstType] = useState<GstType>(job.gstType)
  const [saving, setSaving] = useState(false)

  const setRow = (key: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const total = rows.reduce((sum, r) => sum + (Number(r.qty) || 0) * (Number(r.unitPrice) || 0), 0)
  const usingLines = rows.length > 0

  const save = async () => {
    const cleaned = rows.filter((r) => r.description.trim() || Number(r.unitPrice))
    if (cleaned.some((r) => !r.description.trim())) return toast.error('Every line needs a description')
    if (cleaned.some((r) => !(Number(r.qty) > 0) || Number(r.unitPrice) < 0 || Number.isNaN(Number(r.unitPrice)))) return toast.error('Check the quantities and prices')
    if (!usingLines && !(Number(directValue) >= 0)) return toast.error('Enter a valid price')
    setSaving(true)
    try {
      await updateJobPrice(job.id, {
        lineItems: cleaned.map((r) => ({ description: r.description.trim(), qty: Number(r.qty), unitPrice: Number(r.unitPrice) })),
        value: Number(directValue) || 0,
        gstType,
      })
      toast.success('Price updated')
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update price')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit price — {job.number}</DialogTitle>
          <DialogDescription>
            {usingLines
              ? 'Change a quantity or price and the contract value updates. Invoices already sent are not changed.'
              : 'This job has no scope lines, so set the contract value directly — or add lines below. Invoices already sent are not changed.'}
          </DialogDescription>
        </DialogHeader>

        {usingLines ? (
          <div className="space-y-2">
            <div className="hidden grid-cols-[1fr_70px_100px_90px_32px] gap-2 px-1 text-xs text-muted-foreground sm:grid">
              <span>Description</span>
              <span>Qty</span>
              <span>Unit price</span>
              <span className="text-right">Total</span>
              <span />
            </div>
            {rows.map((r) => (
              <div key={r.key} className="grid grid-cols-[1fr_70px_100px] items-center gap-2 sm:grid-cols-[1fr_70px_100px_90px_32px]">
                <Input value={r.description} onChange={(e) => setRow(r.key, { description: e.target.value })} className="col-span-3 sm:col-span-1" placeholder="Description" />
                <Input type="number" inputMode="decimal" min="0" step="any" value={r.qty} onChange={(e) => setRow(r.key, { qty: e.target.value })} />
                <Input type="number" inputMode="decimal" min="0" step="any" value={r.unitPrice} onChange={(e) => setRow(r.key, { unitPrice: e.target.value })} />
                <span className="text-right text-sm font-medium">{formatMoney((Number(r.qty) || 0) * (Number(r.unitPrice) || 0))}</span>
                <Button variant="ghost" size="icon" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))} title="Remove line">
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <div>
            <label className="text-sm font-medium">Contract value</label>
            <Input type="number" inputMode="decimal" min="0" step="any" value={directValue} onChange={(e) => setDirectValue(e.target.value)} className="mt-1" />
          </div>
        )}

        <Button
          variant="secondary"
          size="sm"
          className="w-fit"
          onClick={() => setRows((prev) => [...prev, { key: crypto.randomUUID(), description: '', qty: '1', unitPrice: '0' }])}
        >
          <Plus className="size-4" /> Add line
        </Button>

        <div>
          <label className="text-sm font-medium">GST</label>
          <GstTypeSelect value={gstType} onChange={setGstType} allowInclusive={business.isGstRegistered || job.gstType === 'gst_inclusive'} />
          <p className="mt-1 text-xs text-muted-foreground">Pick GST-free to take GST off this job. Invoices you raise from it start with the same setting.</p>
        </div>

        <div className="flex justify-between border-t border-border pt-3 text-sm">
          <span className="text-muted-foreground">Contract value</span>
          <span className="font-semibold">{formatMoney(usingLines ? total : Number(directValue) || 0)}</span>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? 'Saving...' : 'Save price'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
