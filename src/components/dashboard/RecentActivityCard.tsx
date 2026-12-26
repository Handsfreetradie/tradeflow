import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { DollarSign, Eye, HardHat, Send, type LucideIcon } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useInvoicesStore } from '@/lib/store/invoices-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useQuotesStore } from '@/lib/store/quotes-store'
import { formatDate, formatMoney, toDateKey } from '@/lib/utils'

interface Activity {
  key: string
  icon: LucideIcon
  text: string
  /** A full timestamp, or just YYYY-MM-DD for payments (only the day is recorded). */
  at: string
  to: string
}

const MAX_ITEMS = 8

function when(at: string) {
  const day = at.length === 10 ? at : toDateKey(new Date(at))
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const label = day === toDateKey(new Date()) ? 'Today' : day === toDateKey(yesterday) ? 'Yesterday' : formatDate(day)
  return at.length === 10 ? label : `${label}, ${new Date(at).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}`
}

/** What's happened lately, put together from the records themselves. */
export function RecentActivityCard() {
  const navigate = useNavigate()
  const { invoices } = useInvoicesStore()
  const { quotes } = useQuotesStore()
  const { jobs } = useJobsStore()

  const activity = useMemo(() => {
    const list: Activity[] = []
    for (const i of invoices) {
      const to = `/invoices/${i.id}`
      if (i.sentAt) list.push({ key: `sent-${i.id}`, icon: Send, text: `${i.number} sent to ${i.customer}`, at: i.sentAt, to })
      if (i.firstViewedAt) list.push({ key: `view-${i.id}`, icon: Eye, text: `${i.customer} opened ${i.number}`, at: i.firstViewedAt, to })
      for (const p of i.payments) list.push({ key: p.id, icon: DollarSign, text: `${i.customer} paid ${formatMoney(p.amount)}`, at: p.date, to })
    }
    for (const q of quotes) {
      if (q.firstViewedAt) list.push({ key: `view-${q.id}`, icon: Eye, text: `${q.customer} opened quote ${q.number}`, at: q.firstViewedAt, to: `/quotes/${q.id}` })
    }
    for (const j of jobs) {
      for (const c of j.checkIns) {
        list.push({
          key: c.id,
          icon: HardHat,
          text: c.checkOut ? `${c.employeeName} finished up at ${j.title}` : `${c.employeeName} started at ${j.title}`,
          at: c.checkOut ?? c.checkIn,
          to: `/jobs/${j.id}`,
        })
      }
    }
    return list.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, MAX_ITEMS)
  }, [invoices, quotes, jobs])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-2">
        {activity.length === 0 ? (
          <p className="py-3 text-center text-sm text-muted-foreground">Invoices sent, payments and site visits will show up here.</p>
        ) : (
          <ul>
            {activity.map((a) => (
              <li key={a.key}>
                <button onClick={() => navigate(a.to)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-secondary">
                  <a.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block text-sm">{a.text}</span>
                    <span className="block text-xs text-muted-foreground">{when(a.at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
