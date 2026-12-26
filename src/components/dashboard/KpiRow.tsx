import { useMemo } from 'react'
import type { LucideIcon } from 'lucide-react'
import { DollarSign, FileWarning, FileSpreadsheet, Hammer, PiggyBank } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { balanceDue, isOverdue, isOwing } from '@/lib/invoiceStatus'
import { cn, formatCurrency, toDateKey } from '@/lib/utils'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useQuotesStore, quoteTotal } from '@/lib/store/quotes-store'
import { useInvoicesStore } from '@/lib/store/invoices-store'

/** `points` is one real figure per month, oldest first. */
function Sparkline({ points, tone }: { points: number[]; tone: 'success' }) {
  const max = Math.max(...points)
  const w = 100
  const h = 24
  const path = points.map((p, i) => `${(i / (points.length - 1)) * w},${h - 1 - (max > 0 ? p / max : 0) * (h - 2)}`).join(' ')
  const stroke = { success: 'stroke-success' }[tone]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" fill="none" className="h-6 w-full">
      <polyline
        points={path}
        className={cn(stroke)}
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function KpiCard({
  icon: Icon,
  iconTone,
  label,
  value,
  supporting,
  trend,
}: {
  icon: LucideIcon
  iconTone: string
  label: string
  value: string
  supporting: string
  trend?: { points: number[]; label: string }
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2.5">
        <div className={cn('flex size-8 items-center justify-center rounded-lg', iconTone)}>
          <Icon className="size-4" />
        </div>
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
      <div className="mt-3">
        <p className="truncate text-2xl font-semibold tracking-tight">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{supporting}</p>
        {trend && trend.points.some((p) => p > 0) && (
          <div className="mt-2.5" role="img" aria-label={trend.label} title={trend.label}>
            <Sparkline points={trend.points} tone="success" />
          </div>
        )}
      </div>
    </Card>
  )
}

export function KpiRow() {
  const { jobs } = useJobsStore()
  const { quotes } = useQuotesStore()
  const { invoices } = useInvoicesStore()

  const jobsInProgress = useMemo(() => {
    const inProgress = jobs.filter((j) => j.status === 'In Progress')
    const weekOut = new Date()
    weekOut.setDate(weekOut.getDate() + 7)
    const dueThisWeek = inProgress.filter((j) => new Date(j.dueDate) <= weekOut).length
    return { count: inProgress.length, note: `${dueThisWeek} due this week` }
  }, [jobs])

  const revenue = useMemo(() => {
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    return invoices
      .flatMap((inv) => inv.payments)
      .filter((p) => new Date(p.date) >= thirtyDaysAgo)
      .reduce((sum, p) => sum + p.amount, 0)
  }, [invoices])

  const paidThisMonth = useMemo(() => {
    const now = new Date()
    return invoices
      .flatMap((inv) => inv.payments)
      .filter((p) => {
        const d = new Date(p.date)
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
      })
      .reduce((sum, p) => sum + p.amount, 0)
  }, [invoices])

  const monthlyPayments = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const month = toDateKey(new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)).slice(0, 7)
      return invoices.flatMap((inv) => inv.payments).filter((p) => p.date.startsWith(month)).reduce((sum, p) => sum + p.amount, 0)
    })
  }, [invoices])

  const outstanding = useMemo(() => {
    const unpaid = invoices.filter(isOwing)
    const overdueCount = unpaid.filter((i) => isOverdue(i)).length
    const value = unpaid.reduce((sum, i) => sum + balanceDue(i), 0)
    return { value, overdueCount }
  }, [invoices])

  const openQuotes = useMemo(() => {
    const open = quotes.filter((q) => q.status === 'Draft' || q.status === 'Sent')
    const value = open.reduce((sum, q) => sum + quoteTotal(q), 0)
    return { value, sent: open.filter((q) => q.status === 'Sent').length }
  }, [quotes])

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      <KpiCard
        icon={DollarSign}
        iconTone="bg-success/10 text-success"
        label="Money In"
        value={formatCurrency(revenue)}
        supporting="last 30 days, inc GST"
      />
      <KpiCard
        icon={FileWarning}
        iconTone="bg-destructive/10 text-destructive"
        label="Outstanding Invoices"
        value={formatCurrency(outstanding.value)}
        supporting={`${outstanding.overdueCount} invoice${outstanding.overdueCount === 1 ? '' : 's'} overdue`}
      />
      <KpiCard
        icon={FileSpreadsheet}
        iconTone="bg-primary/10 text-primary"
        label="Open Quotes"
        value={formatCurrency(openQuotes.value)}
        supporting={`${openQuotes.sent} awaiting reply`}
      />
      <KpiCard
        icon={Hammer}
        iconTone="bg-purple/10 text-purple"
        label="Jobs in Progress"
        value={String(jobsInProgress.count)}
        supporting={jobsInProgress.note}
      />
      <KpiCard
        icon={PiggyBank}
        iconTone="bg-success/10 text-success"
        label="Paid This Month"
        value={formatCurrency(paidThisMonth)}
        supporting="this calendar month"
        trend={{ points: monthlyPayments, label: 'Money received each month, last 6 months' }}
      />
    </div>
  )
}
