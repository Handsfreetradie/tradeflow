import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { csvRow, downloadCsv } from '@/lib/csvExport'
import { balanceDue, daysOverdue, isOwing } from '@/lib/invoiceStatus'
import { useInvoicesStore } from '@/lib/store/invoices-store'
import { cn, formatDate, formatMoney, toDateKey } from '@/lib/utils'

const BUCKETS = [
  { label: 'Not due yet', test: (days: number) => days === 0, tone: '' },
  { label: '1–30 days late', test: (days: number) => days >= 1 && days <= 30, tone: 'text-warning' },
  { label: '31–60 days late', test: (days: number) => days >= 31 && days <= 60, tone: 'text-destructive' },
  { label: 'Over 60 days late', test: (days: number) => days > 60, tone: 'text-destructive' },
]

/** Who owes what, and how late it is. Amounts include GST — it's what will land in the bank. */
export function MoneyOwedReport() {
  const { invoices } = useInvoicesStore()
  const navigate = useNavigate()

  const rows = useMemo(
    () =>
      invoices
        .filter(isOwing)
        .map((invoice) => ({ invoice, owing: balanceDue(invoice), days: daysOverdue(invoice) }))
        .sort((a, b) => b.days - a.days || b.owing - a.owing),
    [invoices]
  )
  const total = rows.reduce((sum, r) => sum + r.owing, 0)

  const exportCsv = () =>
    downloadCsv(
      `Money-owed-${toDateKey(new Date())}.csv`,
      [
        csvRow(['Customer', 'Invoice', 'Issued', 'Due', 'Days late', 'Owing (inc GST)']),
        ...rows.map((r) => csvRow([r.invoice.customer, r.invoice.number, r.invoice.date, r.invoice.dueDate, r.days, r.owing.toFixed(2)])),
        csvRow(['Total', '', '', '', '', total.toFixed(2)]),
      ].join('\n')
    )

  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState icon={CheckCircle2} title="Nobody owes you money" description="Every invoice you've sent has been paid." />
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {BUCKETS.map((b) => {
          const inBucket = rows.filter((r) => b.test(r.days))
          return (
            <Card key={b.label} className="p-4">
              <p className="text-xs text-muted-foreground">{b.label}</p>
              <p className={cn('mt-1 text-lg font-semibold', inBucket.length > 0 && b.tone)}>{formatMoney(inBucket.reduce((sum, r) => sum + r.owing, 0))}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {inBucket.length} invoice{inBucket.length === 1 ? '' : 's'}
              </p>
            </Card>
          )
        })}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>{formatMoney(total)} owed to you (inc GST)</CardTitle>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Download />
            Export
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead className="hidden sm:table-cell">Due</TableHead>
                <TableHead>Late</TableHead>
                <TableHead className="text-right">Owing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ invoice, owing, days }) => (
                <TableRow key={invoice.id} className="cursor-pointer" onClick={() => navigate(`/invoices/${invoice.id}`)}>
                  <TableCell>
                    <p className="font-medium">{invoice.customer}</p>
                    <p className="text-xs text-muted-foreground">{invoice.number}</p>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(invoice.dueDate)}</TableCell>
                  <TableCell className={cn(days === 0 ? 'text-muted-foreground' : days > 30 ? 'text-destructive' : 'text-warning')}>
                    {days === 0 ? 'Not yet' : `${days} day${days === 1 ? '' : 's'}`}
                  </TableCell>
                  <TableCell className="text-right font-medium">{formatMoney(owing)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
