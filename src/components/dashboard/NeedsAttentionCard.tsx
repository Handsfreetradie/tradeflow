import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, ChevronRight, CircleDollarSign, FileClock, FilePen, FileText, Tag, type LucideIcon } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { balanceDue, isOverdue } from '@/lib/invoiceStatus'
import { useInvoicesStore } from '@/lib/store/invoices-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useQuotesStore, quoteTotal } from '@/lib/store/quotes-store'
import { cn, formatCurrency } from '@/lib/utils'

const FOLLOW_UP_AFTER_DAYS = 7

interface Item {
  key: string
  icon: LucideIcon
  tone: string
  title: string
  detail: string
  to: string
}

const names = (list: string[]) => (list.length <= 2 ? list.join(' and ') : `${list[0]}, ${list[1]} and ${list.length - 2} more`)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The to-do list the records already imply: money to chase, work to bill, quotes to follow up. Hidden when there's nothing. */
export function NeedsAttentionCard() {
  const { invoices, loading: invoicesLoading } = useInvoicesStore()
  const { jobs, loading: jobsLoading } = useJobsStore()
  const { quotes, loading: quotesLoading } = useQuotesStore()
  const navigate = useNavigate()

  const items = useMemo<Item[]>(() => {
    const result: Item[] = []

    const overdue = invoices.filter((i) => isOverdue(i))
    if (overdue.length > 0) {
      result.push({
        key: 'overdue',
        icon: CircleDollarSign,
        tone: 'bg-destructive/10 text-destructive',
        title: `${plural(overdue.length, 'invoice')} overdue — ${formatCurrency(overdue.reduce((sum, i) => sum + balanceDue(i), 0))}`,
        detail: names([...new Set(overdue.map((i) => i.customer))]),
        to: overdue.length === 1 ? `/invoices/${overdue[0].id}` : '/reports?tab=owed',
      })
    }

    const invoicedJobs = new Set(invoices.map((i) => i.jobId))
    const unbilled = jobs.filter((j) => j.status === 'Completed' && !invoicedJobs.has(j.id))
    if (unbilled.length > 0) {
      const value = unbilled.reduce((sum, j) => sum + j.value, 0)
      result.push({
        key: 'unbilled',
        icon: FileText,
        tone: 'bg-primary/10 text-primary',
        title: `${plural(unbilled.length, 'finished job')} not invoiced${value > 0 ? ` — ${formatCurrency(value)} + GST` : ''}`,
        detail: names(unbilled.map((j) => j.title)),
        to: unbilled.length === 1 ? `/invoices/new?jobId=${unbilled[0].id}` : '/jobs?status=Completed',
      })
    }

    const accepted = quotes.filter((q) => q.status === 'Accepted' && !q.jobId)
    if (accepted.length > 0) {
      result.push({
        key: 'accepted',
        icon: Award,
        tone: 'bg-success/10 text-success',
        title: `${plural(accepted.length, 'accepted quote')} to turn into a job`,
        detail: names(accepted.map((q) => q.customer)),
        to: accepted.length === 1 ? `/quotes/${accepted[0].id}` : '/quotes?status=Accepted',
      })
    }

    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - FOLLOW_UP_AFTER_DAYS)
    const quiet = quotes.filter((q) => q.status === 'Sent' && new Date(q.date) < cutoff)
    if (quiet.length > 0) {
      result.push({
        key: 'quotes',
        icon: FileClock,
        tone: 'bg-warning/10 text-warning',
        title: `${plural(quiet.length, 'quote')} to follow up — ${formatCurrency(quiet.reduce((sum, q) => sum + quoteTotal(q), 0))}`,
        detail: `No answer in over a week: ${names(quiet.map((q) => q.customer))}`,
        to: quiet.length === 1 ? `/quotes/${quiet[0].id}` : '/quotes?status=Sent',
      })
    }

    const drafts = invoices.filter((i) => i.status === 'Draft')
    if (drafts.length > 0) {
      result.push({
        key: 'drafts',
        icon: FilePen,
        tone: 'bg-secondary text-muted-foreground',
        title: `${plural(drafts.length, 'draft invoice')} not sent yet`,
        detail: names(drafts.map((i) => i.customer)),
        to: drafts.length === 1 ? `/invoices/${drafts[0].id}` : '/invoices?status=Draft',
      })
    }

    const unpriced = jobs.filter((j) => j.costs.some((c) => c.needsPricing))
    if (unpriced.length > 0) {
      result.push({
        key: 'unpriced',
        icon: Tag,
        tone: 'bg-warning/10 text-warning',
        title: `Materials to price on ${plural(unpriced.length, 'job')}`,
        detail: names(unpriced.map((j) => j.title)),
        to: `/jobs/${unpriced[0].id}`,
      })
    }

    return result
  }, [invoices, jobs, quotes])

  if (invoicesLoading || jobsLoading || quotesLoading || items.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-2">
        <ul className="grid grid-cols-1 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key}>
              <button
                onClick={() => navigate(item.to)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', item.tone)}>
                  <item.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
