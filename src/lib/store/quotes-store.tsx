import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { insertNumbered } from '@/lib/api/docNumbers'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { gstInclusiveTotal } from '@/lib/bas'
import { fetchAll, reportLoadError } from '@/lib/fetchAll'
import { currentQuoteStatus } from '@/lib/invoiceStatus'
import { toDateKey } from '@/lib/utils'
import type { GstType, LineItem, Quote, QuoteStatus } from '@/lib/demo-data'

export interface NewQuoteInput {
  customerId: string
  customer: string
  gstType: GstType
  validityDays: number
  terms: string
  exclusions: string
  notes: string
  lineItems: LineItem[]
}

export interface QuoteEditInput {
  customerId?: string
  gstType?: GstType
  validityDays?: number
  terms?: string
  exclusions?: string
  notes?: string
  lineItems?: LineItem[]
}

interface QuotesContextValue {
  quotes: Quote[]
  loading: boolean
  getQuote: (id: string) => Quote | undefined
  addQuote: (input: NewQuoteInput) => Promise<Quote>
  updateStatus: (id: string, status: QuoteStatus) => Promise<void>
  updateQuote: (id: string, patch: QuoteEditInput) => Promise<void>
  deleteQuote: (id: string) => Promise<void>
  linkJob: (id: string, jobId: string) => Promise<void>
}

const QuotesContext = createContext<QuotesContextValue | null>(null)

export function quoteTotal(quote: Pick<Quote, 'amount' | 'gstType'>) {
  return gstInclusiveTotal(quote.amount, quote.gstType)
}

const QUOTE_SELECT = '*, customer:customers(name), quote_line_items(*)'

type QuoteRow = {
  id: string
  number: string
  customer_id: string
  customer: { name: string } | null
  date: string
  amount: number
  status: string
  job_id: string | null
  gst_type: string
  validity_days: number
  terms: string
  exclusions: string
  notes: string
  share_token: string
  first_viewed_at: string | null
  last_viewed_at: string | null
  view_count: number
  quote_line_items: Array<{ id: string; description: string; qty: number; unit_price: number; sort_order?: number }>
}

function fromRow(row: QuoteRow): Quote {
  const quote: Quote = {
    id: row.id,
    number: row.number,
    customerId: row.customer_id,
    customer: row.customer?.name ?? '',
    date: row.date,
    amount: row.amount,
    status: row.status as QuoteStatus,
    jobId: row.job_id ?? undefined,
    gstType: row.gst_type as GstType,
    validityDays: row.validity_days,
    terms: row.terms,
    exclusions: row.exclusions,
    notes: row.notes,
    lineItems: [...row.quote_line_items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((li) => ({ id: li.id, description: li.description, qty: li.qty, unitPrice: li.unit_price })),
    shareToken: row.share_token,
    firstViewedAt: row.first_viewed_at ?? undefined,
    lastViewedAt: row.last_viewed_at ?? undefined,
    viewCount: row.view_count,
  }
  return { ...quote, status: currentQuoteStatus(quote) }
}

export function QuotesProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { activeBusinessId } = useActiveBusiness()
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!session || !activeBusinessId) {
      setQuotes([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setQuotes([])
    fetchAll<QuoteRow>((from, to) =>
      supabase.from('quotes').select(QUOTE_SELECT).eq('business_id', activeBusinessId).order('date', { ascending: false }).order('id').range(from, to)
    )
      .then((rows) => {
        if (!cancelled) setQuotes(rows.map(fromRow))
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

  const getQuote = useCallback((id: string) => quotes.find((q) => q.id === id), [quotes])

  const addQuote = useCallback(async (input: NewQuoteInput) => {
    const amount = input.lineItems.reduce((sum, li) => sum + li.qty * li.unitPrice, 0)

    const { data: row, error } = await insertNumbered('quote', activeBusinessId, (number) => supabase
      .from('quotes')
      .insert({
        business_id: activeBusinessId ?? undefined,
        number,
        customer_id: input.customerId,
        date: toDateKey(new Date()),
        amount,
        status: 'Draft',
        gst_type: input.gstType,
        validity_days: input.validityDays,
        terms: input.terms,
        exclusions: input.exclusions,
        notes: input.notes,
      })
      .select('*, customer:customers(name)')
      .single())
    if (error || !row) throw new Error(error?.message ?? 'Failed to create quote')

    if (input.lineItems.length > 0) {
      const { error: liError } = await supabase
        .from('quote_line_items')
        .insert(input.lineItems.map((li, i) => ({ quote_id: row.id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })))
      if (liError) {
        await supabase.from('quotes').delete().eq('id', row.id)
        throw new Error(liError.message)
      }
    }

    const created = fromRow({ ...(row as unknown as QuoteRow), quote_line_items: input.lineItems.map((li, i) => ({ id: li.id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })) })
    setQuotes((prev) => [created, ...prev])
    return created
  }, [activeBusinessId])

  const updateStatus = useCallback(async (id: string, status: QuoteStatus) => {
    const { error } = await supabase.from('quotes').update({ status }).eq('id', id)
    if (error) throw new Error(error.message)
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, status: currentQuoteStatus({ ...q, status }) } : q)))
  }, [])

  const updateQuote = useCallback(async (id: string, patch: QuoteEditInput) => {
    const amount = patch.lineItems ? patch.lineItems.reduce((sum, li) => sum + li.qty * li.unitPrice, 0) : undefined
    const { error } = await supabase
      .from('quotes')
      .update({
        ...(patch.customerId !== undefined ? { customer_id: patch.customerId } : {}),
        ...(patch.gstType !== undefined ? { gst_type: patch.gstType } : {}),
        ...(patch.validityDays !== undefined ? { validity_days: patch.validityDays } : {}),
        ...(patch.terms !== undefined ? { terms: patch.terms } : {}),
        ...(patch.exclusions !== undefined ? { exclusions: patch.exclusions } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(amount !== undefined ? { amount } : {}),
      })
      .eq('id', id)
    if (error) throw new Error(error.message)

    if (patch.lineItems) {
      const { data: oldRows, error: oldError } = await supabase.from('quote_line_items').select('id').eq('quote_id', id)
      if (oldError) throw new Error(oldError.message)
      if (patch.lineItems.length > 0) {
        const { error: liError } = await supabase
          .from('quote_line_items')
          .insert(patch.lineItems.map((li, i) => ({ quote_id: id, description: li.description, qty: li.qty, unit_price: li.unitPrice, sort_order: i })))
        if (liError) throw new Error(liError.message)
      }
      const oldIds = (oldRows ?? []).map((r) => r.id)
      if (oldIds.length > 0) {
        const { error: deleteError } = await supabase.from('quote_line_items').delete().in('id', oldIds)
        if (deleteError) throw new Error(deleteError.message)
      }
      const { data: row, error: refetchError } = await supabase.from('quotes').select(QUOTE_SELECT).eq('id', id).single()
      if (refetchError || !row) throw new Error(refetchError?.message ?? 'Failed to reload quote')
      const updated = fromRow(row as unknown as QuoteRow)
      setQuotes((prev) => prev.map((q) => (q.id === id ? updated : q)))
      return
    }

    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)))
  }, [])

  const deleteQuote = useCallback(async (id: string) => {
    const { error } = await supabase.from('quotes').delete().eq('id', id)
    if (error) throw new Error(error.message)
    setQuotes((prev) => prev.filter((q) => q.id !== id))
  }, [])

  const linkJob = useCallback(async (id: string, jobId: string) => {
    const { error } = await supabase.from('quotes').update({ job_id: jobId }).eq('id', id)
    if (error) throw new Error(error.message)
    setQuotes((prev) => prev.map((q) => (q.id === id ? { ...q, jobId } : q)))
  }, [])

  const value = useMemo(
    () => ({ quotes, loading, getQuote, addQuote, updateStatus, updateQuote, deleteQuote, linkJob }),
    [quotes, loading, getQuote, addQuote, updateStatus, updateQuote, deleteQuote, linkJob]
  )

  return <QuotesContext.Provider value={value}>{children}</QuotesContext.Provider>
}

export function useQuotesStore() {
  const ctx = useContext(QuotesContext)
  if (!ctx) throw new Error('useQuotesStore must be used within QuotesProvider')
  return ctx
}
