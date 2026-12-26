import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AlertTriangle, ArrowLeft, FileText, Loader2, Receipt, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { GstTypeSelect } from '@/components/shared/GstTypeSelect'
import { useExpensesStore } from '@/lib/store/expenses-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useBasPeriodsStore } from '@/lib/store/bas-periods-store'
import { gstComponent, quarterFromDate } from '@/lib/bas'
import type { Expense, ExpenseCategory, GstType } from '@/lib/demo-data'
import { cn, formatMoney, toDateKey } from '@/lib/utils'
import { deleteReceipt, getReceiptUrl, scanReceipt, uploadReceipt } from '@/lib/api/receipts'
import { claimEmailInvoiceReceipt, getEmailInvoiceCandidate, markEmailInvoiceCandidateAdded } from '@/lib/api/emailInvoices'
import { getBankFlag, markBankFlagAdded } from '@/lib/api/bankStatement'

const categories: ExpenseCategory[] = ['Materials', 'Fuel', 'Tools & Equipment', 'Subcontractor', 'Vehicle', 'Insurance', 'Office', 'Other']
const MAX_RECEIPT_BYTES = 8 * 1024 * 1024

/** Logs a new expense, or edits one at /expenses/:id/edit. */
export default function ExpenseNew() {
  const { id } = useParams()
  const { expenses, loading } = useExpensesStore()
  if (!id) return <ExpenseForm key="new" />
  if (loading) return null
  const existing = expenses.find((e) => e.id === id)
  return existing ? <ExpenseForm key={id} existing={existing} /> : <Navigate to="/expenses" replace />
}

function ExpenseForm({ existing }: { existing?: Expense }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const emailCandidateId = searchParams.get('emailCandidateId')
  const bankFlagId = searchParams.get('bankFlagId')
  const { addExpense, updateExpense } = useExpensesStore()
  const { jobs } = useJobsStore()
  const { isLocked } = useBasPeriodsStore()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [description, setDescription] = useState(existing?.description ?? '')
  const [category, setCategory] = useState<ExpenseCategory>(existing?.category ?? 'Materials')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [date, setDate] = useState(existing?.date ?? toDateKey(new Date()))
  const [gstType, setGstType] = useState<GstType>(existing?.gstType ?? 'gst_inclusive')
  const [supplier, setSupplier] = useState(existing?.supplier ?? '')
  const [jobId, setJobId] = useState<string>(existing?.jobId ?? 'none')
  const [saving, setSaving] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [receiptPath, setReceiptPath] = useState<string | null>(existing?.receiptStoragePath ?? null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const [receiptFilename, setReceiptFilename] = useState<string | null>(null)
  const [matchedPoNumber, setMatchedPoNumber] = useState<string | null>(null)
  /** Currency the scanned document is priced in — anything other than AUD gets a warning. */
  const [currency, setCurrency] = useState<string | null>(null)

  useEffect(() => {
    if (!emailCandidateId) return
    setScanning(true)
    getEmailInvoiceCandidate(emailCandidateId)
      .then(async (candidate) => {
        if (!candidate) {
          toast.error('That inbox item is no longer available')
          return
        }
        if (candidate.supplier) setSupplier(candidate.supplier)
        if (candidate.amount != null) setAmount(String(candidate.amount))
        if (candidate.date) setDate(candidate.date)
        if (candidate.description) setDescription(candidate.description)
        if (candidate.category) setCategory(candidate.category)
        setGstType(candidate.gstType)
        setCurrency(candidate.currency)

        if (candidate.receiptStoragePath) {
          const claimed = await claimEmailInvoiceReceipt(candidate.receiptStoragePath)
          setReceiptPath(claimed.path)
          setReceiptFilename(claimed.filename)
          if (claimed.isImage) setReceiptPreview(URL.createObjectURL(claimed.blob))

          // The inbox scan couldn't read a total — have another go at the attachment itself.
          if (candidate.amount == null || candidate.currency == null) {
            try {
              const scanned = await scanReceipt(claimed.path)
              if (candidate.amount == null && scanned.amount) setAmount(String(scanned.amount))
              if (candidate.currency == null) setCurrency(scanned.currency)
              if (!candidate.supplier && scanned.supplier) setSupplier(scanned.supplier)
            } catch {
              // Leave the amount blank for the owner to type in.
            }
          }
        }

        if (candidate.jobId) {
          setJobId(candidate.jobId)
          setMatchedPoNumber(candidate.matchedPoNumber)
          toast.success(`Filled in from the email — matched to this job via ${candidate.matchedPoNumber}`)
        } else {
          toast.success('Filled in from the email — check the details below before saving')
        }
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't load that inbox item"))
      .finally(() => setScanning(false))
  }, [emailCandidateId])

  // Pre-fills the form from a flagged bank-statement line; the receipt still has to be attached by hand.
  useEffect(() => {
    if (!bankFlagId) return
    getBankFlag(bankFlagId)
      .then((flag) => {
        if (!flag) {
          toast.error('That bank line is no longer available')
          return
        }
        setDescription(flag.suggestedSupplier ?? flag.description)
        if (flag.suggestedSupplier) setSupplier(flag.suggestedSupplier)
        setAmount(String(flag.amount))
        setDate(flag.date)
        if (flag.suggestedCategory) setCategory(flag.suggestedCategory)
        toast.success('Filled in from your bank statement — attach the receipt if you have it')
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't load that bank line"))
  }, [bankFlagId])

  // Show the photo that's already attached when editing.
  useEffect(() => {
    if (!existing?.receiptStoragePath) return
    getReceiptUrl(existing.receiptStoragePath).then((url) => setReceiptPreview((prev) => prev ?? url))
  }, [existing?.receiptStoragePath])

  const canSubmit = description.trim() && Number(amount) > 0 && date && !scanning && !saving
  const exGst = Number(amount) || 0
  const gst = gstComponent(exGst, gstType)

  const handleReceiptSelected = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_RECEIPT_BYTES) {
      toast.error('Receipt photo is too large (max 8MB)')
      return
    }
    setReceiptPreview(URL.createObjectURL(file))
    setScanning(true)
    try {
      const path = await uploadReceipt(file)
      setReceiptPath(path)
      if (existing) {
        // The details were already checked when it was logged — don't write over them.
        toast.success('Receipt attached — save to keep it')
        return
      }
      const scanned = await scanReceipt(path)
      if (scanned.supplier) setSupplier(scanned.supplier)
      if (scanned.amount) setAmount(String(scanned.amount))
      setCurrency(scanned.currency)
      if (scanned.date) setDate(scanned.date)
      if (scanned.description) setDescription(scanned.description)
      if (scanned.category) setCategory(scanned.category)
      if (scanned.includesGst !== null) setGstType(scanned.includesGst ? 'gst_inclusive' : 'gst_free')
      toast.success('Receipt scanned — check the details below')
    } catch (e) {
      const message = e instanceof Error ? e.message : ''
      if (message === 'Receipt scanning is not configured yet') {
        toast.info('Receipt attached — enter the amount and details manually for now')
      } else {
        toast.error(message || "Couldn't read that receipt — fill in the details manually")
      }
    } finally {
      setScanning(false)
    }
  }

  const removeReceipt = () => {
    // An already-saved receipt is only deleted once the change is saved.
    if (receiptPath && receiptPath !== existing?.receiptStoragePath) deleteReceipt(receiptPath).catch(() => {})
    setReceiptPath(null)
    setReceiptPreview(null)
    setReceiptFilename(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const submit = async () => {
    if (!canSubmit) return
    setSaving(true)
    const input = {
      description: description.trim(),
      category,
      amount: Number(amount),
      date,
      gstType,
      supplier: supplier.trim() || undefined,
      jobId: jobId === 'none' ? undefined : jobId,
      receiptStoragePath: receiptPath ?? undefined,
    }
    try {
      if (existing) {
        await updateExpense(existing.id, input)
        toast.success('Expense updated')
      } else {
        const expense = await addExpense(input)
        // The expense is saved by now. If ticking it off the inbox or bank list fails, say that — not "couldn't save".
        try {
          if (emailCandidateId) await markEmailInvoiceCandidateAdded(emailCandidateId, expense.id, matchedPoNumber)
          if (bankFlagId) await markBankFlagAdded(bankFlagId, expense.id)
        } catch {
          toast.warning("Expense saved, but it may still show in the list it came from. Dismiss it there so it isn't added twice.")
        }
      }
      if (isLocked(quarterFromDate(new Date(date)))) {
        toast.warning("This date falls in a BAS period you've already marked as lodged — it won't count toward that quarter's set-aside total.")
      }
      navigate('/expenses')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save the expense')
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
        <ArrowLeft />
        Back
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{existing ? 'Edit expense' : 'Log Expense'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Track a business expense, optionally against a job.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{existing ? 'Receipt' : 'Scan a receipt'}</CardTitle>
        </CardHeader>
        <CardContent>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleReceiptSelected(e.target.files?.[0])}
          />
          {receiptPreview || receiptPath || (emailCandidateId && scanning) ? (
            <div className="flex items-center gap-3">
              {receiptPreview ? (
                <img src={receiptPreview} alt="Receipt preview" className="h-16 w-16 rounded-lg border border-border object-cover" />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/40">
                  <FileText className="size-6 text-muted-foreground" />
                </div>
              )}
              <div className="flex-1 text-sm">
                {scanning ? (
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" />
                    {emailCandidateId ? 'Loading from your inbox...' : 'Reading receipt...'}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {receiptFilename ? `${receiptFilename} — ` : ''}{existing ? 'Receipt attached.' : 'Details filled in below — check them before saving.'}
                  </span>
                )}
              </div>
              <Button variant="ghost" size="sm" aria-label="Remove receipt" onClick={removeReceipt} disabled={scanning}>
                <X />
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Receipt />
              Take or upload a photo
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Expense details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Cable & fittings" className="mt-1" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Category</label>
              <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">{gstType === 'gst_inclusive' ? 'Amount before GST ($)' : 'Amount ($)'}</label>
              <Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="mt-1" />
            </div>
          </div>

          {gst > 0 && (
            <div className={cn('flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm', bankFlagId ? 'border-warning/40 bg-warning/10' : 'border-border bg-secondary/40')}>
              <p>
                {formatMoney(exGst)} + {formatMoney(gst)} GST = <span className="font-medium">{formatMoney(exGst + gst)} total</span>
                <span className="block text-xs text-muted-foreground">
                  {bankFlagId
                    ? 'The amount came from your bank statement, so it already has GST in it. Take it off, or set GST below to GST-free if none was charged.'
                    : 'The total should match your receipt.'}
                </span>
              </p>
              <Button variant="secondary" size="sm" onClick={() => setAmount((exGst / 1.1).toFixed(2))}>
                {formatMoney(exGst)} already includes GST
              </Button>
            </div>
          )}

          {currency && currency !== 'AUD' && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <p>
                This receipt is priced in <span className="font-medium">{currency}</span>, so the amount above is in {currency}, not Australian dollars. Change it to the AUD amount that came off your card or bank statement before saving.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Date</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">GST</label>
              <GstTypeSelect value={gstType} onChange={setGstType} />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Supplier (optional)</label>
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="e.g. CMI Electrical Wholesale" className="mt-1" />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Link to a job (optional)</label>
            <Select value={jobId} onValueChange={setJobId}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No linked job</SelectItem>
                {jobs.map((j) => (
                  <SelectItem key={j.id} value={j.id}>
                    {j.number} — {j.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => navigate('/expenses')}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} onClick={submit}>
          {saving ? 'Saving…' : existing ? 'Save changes' : 'Save expense'}
        </Button>
      </div>
    </div>
  )
}
