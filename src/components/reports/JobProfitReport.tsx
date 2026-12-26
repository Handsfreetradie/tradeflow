import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Briefcase, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { csvRow, downloadCsv } from '@/lib/csvExport'
import { useInvoicesStore } from '@/lib/store/invoices-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { cn, formatCurrency, toDateKey } from '@/lib/utils'

/** What each job brought in against what was logged to it. Everything excludes GST. */
export function JobProfitReport() {
  const { jobs } = useJobsStore()
  const { invoices } = useInvoicesStore()
  const navigate = useNavigate()
  const [show, setShow] = useState<'Completed' | 'active'>('Completed')

  const rows = useMemo(() => {
    const invoicedByJob = new Map<string, number>()
    for (const inv of invoices) {
      if (inv.jobId && inv.status !== 'Draft') invoicedByJob.set(inv.jobId, (invoicedByJob.get(inv.jobId) ?? 0) + inv.amount)
    }
    return jobs
      .filter((j) => (show === 'Completed' ? j.status === 'Completed' : j.status === 'In Progress' || j.status === 'On Hold'))
      .map((job) => {
        const invoiced = invoicedByJob.get(job.id) ?? 0
        // A finished job is worth what was billed. One still going is worth its price, or what's been billed if that's more.
        const income = show === 'Completed' && invoiced > 0 ? invoiced : Math.max(job.value, invoiced)
        const costs = job.costs.reduce((sum, c) => sum + c.amount, 0)
        const hours = job.checkIns.reduce((sum, c) => (c.checkOut ? sum + (new Date(c.checkOut).getTime() - new Date(c.checkIn).getTime()) / 3_600_000 : sum), 0)
        const profit = income - costs
        return { job, invoiced, income, costs, hours, profit, margin: income > 0 ? (profit / income) * 100 : null }
      })
      .filter((r) => r.income > 0 || r.costs > 0)
      .sort((a, b) => a.profit - b.profit)
  }, [jobs, invoices, show])

  const totals = rows.reduce((t, r) => ({ income: t.income + r.income, costs: t.costs + r.costs }), { income: 0, costs: 0 })

  const exportCsv = () =>
    downloadCsv(
      `Job-profit-${toDateKey(new Date())}.csv`,
      [
        csvRow(['Job', 'Title', 'Customer', 'Status', 'Income (ex GST)', 'Costs logged', 'Profit', 'Margin %', 'Hours on site']),
        ...rows.map((r) =>
          csvRow([r.job.number, r.job.title, r.job.customer, r.job.status, r.income.toFixed(2), r.costs.toFixed(2), r.profit.toFixed(2), r.margin === null ? '' : r.margin.toFixed(1), r.hours.toFixed(2)])
        ),
      ].join('\n')
    )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Lowest profit first, excluding GST. Only counts costs logged on the job — wages aren't included unless you logged them as a labour cost.
        </p>
        <div className="flex gap-2">
          <Select value={show} onValueChange={(v) => setShow(v as typeof show)}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Completed">Completed jobs</SelectItem>
              <SelectItem value="active">Jobs under way</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="secondary" onClick={exportCsv} disabled={rows.length === 0}>
            <Download />
            Export
          </Button>
        </div>
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={Briefcase} title="Nothing to show yet" description="Jobs appear here once they have a price or costs logged." />
        ) : (
          <>
            <CardHeader>
              <CardTitle>
                {formatCurrency(totals.income - totals.costs)} profit on {rows.length} job{rows.length === 1 ? '' : 's'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Job</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Income</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Costs</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Hours</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                    <TableHead className="text-right">Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.job.id} className="cursor-pointer" onClick={() => navigate(`/jobs/${r.job.id}`)}>
                      <TableCell>
                        <p className="font-medium">{r.job.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.job.number} · {r.job.customer}
                          {r.job.status === 'Completed' && r.invoiced === 0 && <span className="text-warning"> · not invoiced</span>}
                        </p>
                      </TableCell>
                      <TableCell className="hidden text-right text-muted-foreground sm:table-cell">{formatCurrency(r.income)}</TableCell>
                      <TableCell className="hidden text-right text-muted-foreground sm:table-cell">{formatCurrency(r.costs)}</TableCell>
                      <TableCell className="hidden text-right text-muted-foreground md:table-cell">{r.hours > 0 ? r.hours.toFixed(1) : '–'}</TableCell>
                      <TableCell className={cn('text-right font-medium', r.profit < 0 && 'text-destructive')}>{formatCurrency(r.profit)}</TableCell>
                      <TableCell className={cn('text-right', r.margin !== null && r.margin < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                        {r.margin === null ? '–' : `${Math.round(r.margin)}%`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  )
}
