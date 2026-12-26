import { gstInclusiveTotal } from '@/lib/bas'
import type { Invoice, InvoiceStatus, Quote, QuoteStatus } from '@/lib/demo-data'
import { toDateKey } from '@/lib/utils'

/** Whole cents, so float drift (7200 * 1.1 !== 7920) can't leave a paid invoice looking unpaid. */
const toCents = (value: number) => Math.round(value * 100)

export function paidSoFar(invoice: Pick<Invoice, 'payments'>): number {
  return toCents(invoice.payments.reduce((sum, p) => sum + p.amount, 0)) / 100
}

export function balanceDue(invoice: Pick<Invoice, 'amount' | 'gstType' | 'payments'>): number {
  return Math.max(0, toCents(gstInclusiveTotal(invoice.amount, invoice.gstType) - paidSoFar(invoice)) / 100)
}

/** Sent and still owing something. */
export function isOwing(invoice: Invoice): boolean {
  return invoice.status !== 'Draft' && invoice.status !== 'Paid' && balanceDue(invoice) > 0
}

/** Owing and past its due date — includes part-paid ones, which keep the "Partial" badge. Not late on the due date itself. */
export function isOverdue(invoice: Invoice, todayKey = toDateKey(new Date())): boolean {
  return isOwing(invoice) && invoice.dueDate < todayKey
}

export function daysOverdue(invoice: Invoice, today = new Date()): number {
  const [y, m, d] = invoice.dueDate.split('-').map(Number)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  return Math.max(0, Math.round((start - new Date(y, m - 1, d).getTime()) / 86_400_000))
}

/** What the status should be, going by the payments and today's date. */
export function statusFromPayments(invoice: Invoice, todayKey = toDateKey(new Date())): InvoiceStatus {
  if (invoice.status === 'Draft') return 'Draft'
  if (balanceDue(invoice) <= 0) return 'Paid'
  if (paidSoFar(invoice) > 0) return 'Partial'
  return invoice.dueDate < todayKey ? 'Overdue' : 'Sent'
}

export function quoteExpiry(quote: Pick<Quote, 'date' | 'validityDays'>): Date {
  const [y, m, d] = quote.date.split('-').map(Number)
  return new Date(y, m - 1, d + quote.validityDays)
}

/** A sent quote past its "valid until" date shows as Expired; nothing else changes by itself. */
export function currentQuoteStatus(quote: Pick<Quote, 'status' | 'date' | 'validityDays'>, todayKey = toDateKey(new Date())): QuoteStatus {
  return quote.status === 'Sent' && toDateKey(quoteExpiry(quote)) < todayKey ? 'Expired' : quote.status
}
