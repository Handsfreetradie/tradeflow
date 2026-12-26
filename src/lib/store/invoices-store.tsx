import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { insertNumbered } from '@/lib/api/docNumbers'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { gstInclusiveTotal } from '@/lib/bas'
import { fetchAll, reportLoadError } from '@/lib/fetchAll'
import { statusFromPayments } from '@/lib/invoiceStatus'
import { toDateKey } from '@/lib/utils'
import type { GstType, Invoice, InvoiceStatus, LineItem, PaymentMethod } from '@/lib/demo-data'

export interface NewInvoiceInput {
  customerId: string
  customer: string
  gstType: GstType
  dueDate: string
  notes: string
  paymentTerms: string
  lineItems: LineItem[]
  jobId?: string
}

interface InvoicesContextValue {
  invoices: Invoice[]
  loading: boolean
  getInvoice: (id: string) => Invoice | undefined
  addInvoice: (input: NewInvoiceInput) => Promise<Invoice>
  updateInvoice: (id: string, input: NewInvoiceInput) => Promise<Invoice>
  deleteInvoice: (id: string) => Promise<void>
  markSent: (id: string) => Promise<void>
  /** `date` is the day the money arrived (YYYY-MM-DD) — it decides which BAS quarter it lands in. */
  recordPayment: (id: string, amount: number, method: PaymentMethod, date?: string) => Promise<void>
  deletePayment: (id: string, paymentId: string) => Promise<void>
}

const InvoicesContext = createContext<InvoicesContextValue | null>(null)

function invoiceTotal(invoice: Pick<Invoice, 'amount' | 'gstType'>) {
  return gstInclusiveTotal(invoice.amount, invoice.gstType)
}

const INVOICE_SELECT = '*, customer:customers(name), invoice_line_items(*), payments(*)'

type InvoiceRow = {
  id: string
  number: string
  customer_id: string
  customer: { name: string } | null
  date: string
  due_date: string
  amount: number
  status: string
  gst_type: string
  notes: string
  payment_terms: string
  job_id: string | null
  share_token: string
  sent_at: string | null
  first_viewed_at: string | null
  last_viewed_at: string | null
  view_count: number
  invoice_line_items: Array<{ id: string; description: string; qty: number; unit_price: number; sort_order?: number }>
  payments: Array<{ id: string; amount: number; method: string; date: string }>
}

function fromRow(row: InvoiceRow): Invoice {
  const invoice: Invoice = {
    id: row.id,
    number: row.number,
    customerId: row.customer_id,
    customer: row.customer?.name ?? '',
    date: row.date,
    dueDate: row.due_date,
    amount: row.amount,
    status: row.status as InvoiceStatus,
    gstType: row.gst_type as GstType,
    notes: row.notes,
    paymentTerms: row.payment_terms,
    lineItems: [...row.invoice_line_items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((li) => ({ id: li.id, description: li.description, qty: li.qty, unitPrice: li.unit_price })),
    payments: row.payments
      .map((p) => ({ id: p.id, amount: p.amount, method: p.method as PaymentMethod, date: p.date }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    jobId: row.job_id ?? undefined,
    shareToken: row.share_token,
    sentAt: row.sent_at ?? undefined,
    firstViewedAt: row.first_viewed_at ?? undefined,
    lastViewedAt: row.last_viewed_at ?? undefined,
    viewCount: row.view_count,
  }
  // Nothing in the database flips an invoice to Overdue when its due date passes, so work it out here.
  // "Paid" is left as saved: imported invoices can be marked paid without a payment on record.
  return invoice.status === 'Paid' ? invoice : { ...invoice, status: statusFromPayments(invoice) }
}

export function InvoicesProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { activeBusinessId } = useActiveBusiness()
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!session || !activeBusinessId) {
      setInvoices([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setInvoices([])
    fetchAll<InvoiceRow>((from, to) =>
      supabase.from('invoices').select(INVOICE_SELECT).eq('business_id', activeBusinessId).order('date', { ascending: false }).order('id').range(from, to)
    )
      .then((rows) => {
        if (!cancelled) setInvoices(rows.map(fromRow))
      })
      .catch((e) => {
        if (!cancelled) reportLoadError(e)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [session, activeBusinessId])

  const getInvoice = useCallback((id: string) => invoices.find((i) => i.id === id), [invoices])

  const addInvoice = useCallback(async (input: NewInvoiceInput) => {
    const amount = input.lineItems.reduce((sum, li) => sum + li.qty * li.unitPrice, 0)

    const { data: row, error } = await insertNumbered('invoice', activeBusinessId, (number) => supabase
      .from('invoices')
      .insert({
        business_id: activeBusinessId ?? undefined,
        number,
        customer_id: input.customerId,
        date: toDateKey(new Date()),
        due_date: input.dueDate,
        amount,
        status: 'Draft',
        gst_type: input.gstType,
        notes: input.notes,
        payment_terms: input.paymentTerms,
        job_id: input.jobId ?? null,
      })
      .select('*, customer:customers(name)')
      .single())
    if (error || !row) throw new Error(error?.message ?? 'Failed to create invoice')

    if (input.lineItems.length > 0) {
      const { error: liError } = await supabase
        .from('invoice_line_items')
        .insert(input.lineItems.map((li, i) => ({ invoice_id: row.id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })))
      if (liError) {
        // Don't leave a numbered invoice behind with nothing on it.
        await supabase.from('invoices').delete().eq('id', row.id)
        throw new Error(liError.message)
      }
    }

    const created = fromRow({
      ...(row as unknown as InvoiceRow),
      invoice_line_items: input.lineItems.map((li, i) => ({ id: li.id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })),
      payments: [],
    })
    setInvoices((prev) => [created, ...prev])
    return created
  }, [activeBusinessId])

  const updateInvoice = useCallback(async (id: string, input: NewInvoiceInput) => {
    const amount = input.lineItems.reduce((sum, li) => sum + li.qty * li.unitPrice, 0)
    const { error } = await supabase
      .from('invoices')
      .update({
        customer_id: input.customerId,
        due_date: input.dueDate,
        amount,
        gst_type: input.gstType,
        notes: input.notes,
        payment_terms: input.paymentTerms,
      })
      .eq('id', id)
    if (error) throw new Error(error.message)

    // Add the new lines before removing the old ones, so losing signal part-way can't empty the invoice.
    const { data: oldRows, error: oldError } = await supabase.from('invoice_line_items').select('id').eq('invoice_id', id)
    if (oldError) throw new Error(oldError.message)
    if (input.lineItems.length > 0) {
      const { error: liError } = await supabase
        .from('invoice_line_items')
        .insert(input.lineItems.map((li, i) => ({ invoice_id: id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })))
      if (liError) throw new Error(liError.message)
    }
    const oldIds = (oldRows ?? []).map((r) => r.id)
    if (oldIds.length > 0) {
      const { error: deleteError } = await supabase.from('invoice_line_items').delete().in('id', oldIds)
      if (deleteError) throw new Error(deleteError.message)
    }

    const { data: row, error: refetchError } = await supabase.from('invoices').select(INVOICE_SELECT).eq('id', id).single()
    if (refetchError || !row) throw new Error(refetchError?.message ?? 'Failed to reload invoice')
    const updated = fromRow(row as unknown as InvoiceRow)
    setInvoices((prev) => prev.map((i) => (i.id === id ? updated : i)))
    return updated
  }, [])

  const deleteInvoice = useCallback(async (id: string) => {
    const { error } = await supabase.from('invoices').delete().eq('id', id)
    if (error) throw new Error(error.message)
    setInvoices((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const markSent = useCallback(async (id: string) => {
    const sentAt = new Date().toISOString()
    const { error } = await supabase.from('invoices').update({ status: 'Sent', sent_at: sentAt }).eq('id', id)
    if (error) throw new Error(error.message)
    setInvoices((prev) => prev.map((i) => {
      if (i.id !== id) return i
      const sent: Invoice = { ...i, status: 'Sent', sentAt }
      return { ...sent, status: statusFromPayments(sent) }
    }))
  }, [])

  /** Re-reads the invoice after its payments change, and saves the status they add up to. */
  const settle = useCallback(async (id: string) => {
    const { data: row, error } = await supabase.from('invoices').select(INVOICE_SELECT).eq('id', id).single()
    if (error || !row) throw new Error(error?.message ?? 'Failed to reload invoice')
    const saved = row as unknown as InvoiceRow
    const fresh = fromRow(saved)
    const updated: Invoice = { ...fresh, status: statusFromPayments(fresh) }
    setInvoices((prev) => prev.map((i) => (i.id === id ? updated : i)))
    if (updated.status !== saved.status) {
      const { error: statusError } = await supabase.from('invoices').update({ status: updated.status }).eq('id', id)
      if (statusError) throw new Error(statusError.message)
    }
  }, [])

  const recordPayment = useCallback(
    async (id: string, amount: number, method: PaymentMethod, date = toDateKey(new Date())) => {
      const { error } = await supabase.from('payments').insert({ invoice_id: id, amount, method, date })
      if (error) throw new Error(error.message)
      // The money is recorded at this point. Failing here would invite entering it a second time.
      await settle(id).catch(reportLoadError)
    },
    [settle]
  )

  const deletePayment = useCallback(
    async (id: string, paymentId: string) => {
      const { data, error } = await supabase.from('payments').delete().eq('id', paymentId).select('id')
      if (error) throw new Error(error.message)
      if (!data?.length) throw new Error("That payment couldn't be removed (no permission).")
      await settle(id).catch(reportLoadError)
    },
    [settle]
  )

  const value = useMemo(
    () => ({ invoices, loading, getInvoice, addInvoice, updateInvoice, deleteInvoice, markSent, recordPayment, deletePayment }),
    [invoices, loading, getInvoice, addInvoice, updateInvoice, deleteInvoice, markSent, recordPayment, deletePayment]
  )

  return <InvoicesContext.Provider value={value}>{children}</InvoicesContext.Provider>
}

export function useInvoicesStore() {
  const ctx = useContext(InvoicesContext)
  if (!ctx) throw new Error('useInvoicesStore must be used within InvoicesProvider')
  return ctx
}

export { invoiceTotal }
