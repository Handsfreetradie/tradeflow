import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Send, DollarSign, Briefcase, Link as LinkIcon, Eye, Download, Pencil, Trash2, Check } from 'lucide-react'
import { LogoMark } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LineItemsTable } from '@/components/shared/LineItemsTable'
import { SentViewedInfo } from '@/components/shared/SentViewedInfo'
import { SendDocumentDialog } from '@/components/shared/SendDocumentDialog'
import { useInvoicesStore, invoiceTotal } from '@/lib/store/invoices-store'
import { useCustomersStore } from '@/lib/store/customers-store'
import { useBusinessSettings, type BusinessSettings } from '@/lib/store/business-settings-store'
import type { Invoice, Customer, Payment, PaymentMethod } from '@/lib/demo-data'
import { PhoneLink } from '@/components/shared/ContactLinks'
import { daysOverdue, isOverdue } from '@/lib/invoiceStatus'
import { formatMoney, formatDate, toDateKey } from '@/lib/utils'
import { openPdfBlobInNewTab, downloadPdfBlob } from '@/lib/pdf'
import { buildInvoicePdf } from '@/lib/pdfDocument'

function InvoiceDocument({
  invoice,
  customer,
  business,
}: {
  invoice: Invoice
  customer: Customer | undefined
  business: BusinessSettings
}) {
  const paidSoFar = invoice.payments.reduce((sum, p) => sum + p.amount, 0)
  const balanceDue = Math.round((invoiceTotal(invoice) - paidSoFar) * 100) / 100
  const paidInFull = balanceDue <= 0 && paidSoFar > 0
  const credentials = [business.abn && `ABN ${business.abn}`, business.licenceNumber && `Lic. ${business.licenceNumber}`].filter(Boolean).join('  ·  ')
  // A GST-registered business must head the document "Tax Invoice"; one that isn't registered
  // must not use those words at all (ATO requirement) — so this isn't just a style choice.
  const heading = business.isGstRegistered ? 'TAX INVOICE' : 'INVOICE'

  return (
    <div className="p-10">
      {business.logoUrl ? (
        <img src={business.logoUrl} alt={business.businessName} className="size-24 rounded-lg object-contain" />
      ) : (
        <LogoMark className="size-24" />
      )}
      <div className="mt-5 flex items-start justify-between gap-6">
        <div>
          <p className="text-lg font-bold leading-tight tracking-tight">{business.businessName}</p>
          {credentials && <p className="mt-0.5 text-xs text-muted-foreground">{credentials}</p>}
        </div>
        <div className="text-right">
          <h1 className="text-2xl font-bold tracking-tight">{heading}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{invoice.number}</p>
        </div>
      </div>

      <div className="mt-6 border-b border-border" />

      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{paidInFull ? 'Status' : 'Amount due'}</p>
          {paidInFull ? (
            <p className="mt-1 text-3xl font-bold tracking-tight text-success">Paid in full</p>
          ) : (
            <p className="mt-1 text-4xl font-bold tracking-tight text-primary">{formatMoney(Math.max(balanceDue, 0))}</p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Due <span className="font-medium text-foreground">{formatDate(invoice.dueDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </p>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-6 border-y border-border py-5 text-sm">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Bill to</p>
          <p className="mt-2 font-medium">{invoice.customer}</p>
          {customer && (
            <>
              <p className="mt-0.5 text-muted-foreground">{customer.contact}</p>
              <p className="text-muted-foreground">{customer.address}</p>
            </>
          )}
        </div>
        <div className="text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Date issued</p>
          <p className="mt-2 font-medium text-foreground">{formatDate(invoice.date, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
        </div>
      </div>

      <div className="mt-8">
        <LineItemsTable lineItems={invoice.lineItems} gstType={invoice.gstType} />
      </div>

      {paidSoFar > 0 && (
        <div className="mt-6 border-t border-border pt-4 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payments received</p>
          <div className="mt-2 space-y-1.5">
            {invoice.payments.map((p) => (
              <div key={p.id} className="flex justify-between text-muted-foreground">
                <span>
                  {formatDate(p.date)} · {p.method}
                </span>
                <span className="font-medium text-foreground">{formatMoney(p.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(invoice.notes || invoice.paymentTerms || business.bankAccountNumber) && (
        <div className="mt-8 grid grid-cols-1 gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2">
          {invoice.notes && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Notes</p>
              <p className="mt-1.5 text-muted-foreground">{invoice.notes}</p>
            </div>
          )}
          {invoice.paymentTerms && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payment terms</p>
              <p className="mt-1.5 text-muted-foreground">{invoice.paymentTerms}</p>
            </div>
          )}
          {balanceDue > 0 && business.bankAccountNumber && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payment details</p>
              <p className="mt-1.5 text-muted-foreground">
                {business.bankAccountName && <>Acc. name: {business.bankAccountName}<br /></>}
                {business.bankBsb && <>BSB: {business.bankBsb}<br /></>}
                Acc. number: {business.bankAccountNumber}
              </p>
            </div>
          )}
        </div>
      )}

      <p className="mt-10 text-center text-xs text-muted-foreground">Thank you for your business.</p>
    </div>
  )
}

export default function InvoiceDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { loading, getInvoice, markSent, recordPayment, deletePayment, deleteInvoice } = useInvoicesStore()
  const { getCustomer } = useCustomersStore()
  const { settings: business } = useBusinessSettings()
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('Bank Transfer')
  const [paidOn, setPaidOn] = useState(() => toDateKey(new Date()))
  const [savingPayment, setSavingPayment] = useState(false)
  const [removingPayment, setRemovingPayment] = useState<Payment | null>(null)
  const [reminder, setReminder] = useState(false)
  // "Save & send" on the new-document page lands here with the send window already open.
  const [sendOpen, setSendOpen] = useState(() => (location.state as { openSend?: boolean } | null)?.openSend === true)
  const [previewing, setPreviewing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const invoice = id ? getInvoice(id) : undefined
  if (!loading && !invoice) return <Navigate to="/invoices" replace />
  if (!invoice) return null

  const customer = getCustomer(invoice.customerId)
  const total = invoiceTotal(invoice)
  const paidSoFar = invoice.payments.reduce((sum, p) => sum + p.amount, 0)
  // Round to the nearest cent so float drift (e.g. 7200 * 1.1) can't leave a fully-paid invoice showing a fractional balance.
  const balanceDue = Math.round((total - paidSoFar) * 100) / 100

  const value = Math.round(Number(amount) * 100) / 100
  const overpaying = value > balanceDue

  const openPayment = () => {
    setAmount(Math.max(balanceDue, 0).toFixed(2))
    setPaidOn(toDateKey(new Date()))
    setPaymentOpen(true)
  }

  const submitPayment = async () => {
    if (!(value > 0) || !paidOn || savingPayment) return
    setSavingPayment(true)
    try {
      await recordPayment(invoice.id, value, method, paidOn)
      toast.success(`Payment of ${formatMoney(value)} recorded for ${invoice.number}`)
      setPaymentOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not record the payment')
    } finally {
      setSavingPayment(false)
    }
  }

  const removePayment = async () => {
    if (!removingPayment) return
    try {
      await deletePayment(invoice.id, removingPayment.id)
      toast.success('Payment removed')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove the payment')
    }
  }

  const overdue = isOverdue(invoice)
  const lateBy = daysOverdue(invoice)
  const longDate = (date: string) => formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })

  const shareUrl = `${window.location.origin}/i/${invoice.shareToken}`

  const copyLink = () => {
    navigator.clipboard.writeText(shareUrl)
    toast.success('Link copied')
  }

  const emailMessage = (link: string) => {
    const greeting = `Hi ${customer?.contact || invoice.customer},`
    const signOff = `Thanks,\n${business.businessName}`
    return reminder
      ? `${greeting}\n\nJust a friendly reminder that invoice ${invoice.number} was due on ${longDate(invoice.dueDate)}, and ${formatMoney(balanceDue)} is still owing. I've attached another copy.\n\nYou can also view it online:\n${link}\n\nIf you've already paid, please ignore this. If there's a problem, just reply and let me know.\n\n${signOff}`
      : `${greeting}\n\nHere's your invoice ${invoice.number} for ${formatMoney(total)} — see the attached PDF.\n\nYou can also view it online:\n${link}\n\n${signOff}`
  }

  // Opens in the owner's own email app, which can't attach the PDF for them.
  const mailtoFallbackUrl = `mailto:${customer?.email ?? ''}?subject=${encodeURIComponent(
    reminder ? `Reminder: invoice ${invoice.number} is overdue` : `Invoice ${invoice.number} from ${business.businessName}`
  )}&body=${encodeURIComponent(emailMessage(shareUrl).replace(' — see the attached PDF', '').replace(" I've attached another copy.", ''))}`

  const openSend = (asReminder: boolean) => {
    setReminder(asReminder)
    setSendOpen(true)
  }

  const handleSent = async () => {
    if (invoice.status === 'Draft') await markSent(invoice.id)
  }

  const previewPdf = async () => {
    setPreviewing(true)
    try {
      const doc = await buildInvoicePdf({ invoice, customer, business })
      openPdfBlobInNewTab(doc.output('blob'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate the PDF')
    } finally {
      setPreviewing(false)
    }
  }

  const downloadPdf = async () => {
    setDownloading(true)
    try {
      const doc = await buildInvoicePdf({ invoice, customer, business })
      downloadPdfBlob(doc.output('blob'), `Invoice-${invoice.number}.pdf`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate the PDF')
    } finally {
      setDownloading(false)
    }
  }

  const removeInvoice = async () => {
    try {
      await deleteInvoice(invoice.id)
      toast.success(`${invoice.number} deleted`)
      navigate('/invoices')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to delete invoice')
    }
  }

  const markAsSent = async () => {
    try {
      await markSent(invoice.id)
      toast.success(`${invoice.number} marked as sent`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to update status')
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
            <ArrowLeft />
            Back
          </Button>
          <StatusBadge status={invoice.status} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.jobId && (
            <Button variant="secondary" onClick={() => navigate(`/jobs/${invoice.jobId}`)}>
              <Briefcase />
              View linked job
            </Button>
          )}
          {invoice.status === 'Draft' && (
            <Button variant="secondary" onClick={() => navigate(`/invoices/${invoice.id}/edit`)}>
              <Pencil />
              Edit
            </Button>
          )}
          <Button variant="secondary" onClick={copyLink}>
            <LinkIcon />
            Copy link
          </Button>
          <Button variant="secondary" disabled={previewing} onClick={previewPdf}>
            <Eye />
            {previewing ? 'Preparing…' : 'Preview'}
          </Button>
          <Button variant="secondary" disabled={downloading} onClick={downloadPdf}>
            <Download />
            {downloading ? 'Preparing…' : 'Download'}
          </Button>
          <Button variant="secondary" onClick={() => openSend(overdue)}>
            <Send />
            {invoice.status === 'Draft' ? 'Send invoice' : overdue ? 'Send reminder' : 'Email invoice'}
          </Button>
          {invoice.status === 'Draft' && (
            <Button variant="secondary" onClick={markAsSent}>
              <Check />
              Mark as sent
            </Button>
          )}
          {invoice.status !== 'Draft' && balanceDue > 0 && (
            <Button onClick={openPayment}>
              <DollarSign />
              Record payment
            </Button>
          )}
          <Button variant="secondary" onClick={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete
          </Button>
        </div>
      </div>

      <SentViewedInfo
        status={invoice.status}
        sentAt={invoice.sentAt}
        firstViewedAt={invoice.firstViewedAt}
        viewCount={invoice.viewCount}
        layout="row"
      />

      {overdue && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
          <p className="text-sm">
            <span className="font-medium text-destructive">
              {lateBy} day{lateBy === 1 ? '' : 's'} overdue
            </span>{' '}
            — {formatMoney(balanceDue)} still owing.
          </p>
          <PhoneLink phone={customer?.phone} />
        </div>
      )}

      {invoice.payments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {invoice.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">
                  {longDate(p.date)} · {p.method}
                </span>
                <span className="flex items-center gap-1 font-medium">
                  {formatMoney(p.amount)}
                  <Button variant="ghost" size="icon" aria-label={`Remove payment of ${formatMoney(p.amount)}`} onClick={() => setRemovingPayment(p)}>
                    <Trash2 className="text-muted-foreground" />
                  </Button>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden">
        <InvoiceDocument invoice={invoice} customer={customer} business={business} />
      </Card>

      <SendDocumentDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        to={customer?.email ?? ''}
        fromName={business.businessName}
        defaultSubject={reminder ? `Reminder: invoice ${invoice.number} is overdue` : `Invoice ${invoice.number} from ${business.businessName}`}
        defaultMessage={emailMessage('{{link}}')}
        mailtoFallbackUrl={mailtoFallbackUrl}
        linkUrl={shareUrl}
        linkText="Click here"
        filename={`Invoice-${invoice.number}.pdf`}
        documentPreview={<InvoiceDocument invoice={invoice} customer={customer} business={business} />}
        buildPdf={() => buildInvoicePdf({ invoice, customer, business })}
        onSent={handleSent}
      />

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record a payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Balance due: <span className="font-medium text-foreground">{formatMoney(Math.max(balanceDue, 0))}</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Amount ($)</label>
                <Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Method</label>
                <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label htmlFor="paid-on" className="text-xs font-medium text-muted-foreground">
                Date the money arrived
              </label>
              <Input id="paid-on" type="date" max={toDateKey(new Date())} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className="mt-1" />
              <p className="mt-1 text-xs text-muted-foreground">This decides which BAS quarter it counts in.</p>
            </div>
            {overpaying && <p className="text-sm text-warning">That's {formatMoney(value - balanceDue)} more than is owing.</p>}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setPaymentOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitPayment} disabled={!(value > 0) || !paidOn || savingPayment}>
              {savingPayment ? 'Saving…' : 'Record payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removingPayment}
        onOpenChange={(open) => !open && setRemovingPayment(null)}
        title={`Remove the ${formatMoney(removingPayment?.amount ?? 0)} payment?`}
        description="Use this if it was entered by mistake. The invoice goes back to owing that amount."
        confirmLabel="Remove payment"
        variant="danger"
        onConfirm={removePayment}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${invoice.number}?`}
        description={
          invoice.status === 'Draft'
            ? "This permanently deletes the draft invoice. This can't be undone."
            : `This invoice has been ${invoice.status.toLowerCase()} — deleting it permanently removes it and any recorded payments from your records. This can't be undone.`
        }
        confirmLabel="Delete"
        variant="danger"
        onConfirm={removeInvoice}
      />
    </div>
  )
}
