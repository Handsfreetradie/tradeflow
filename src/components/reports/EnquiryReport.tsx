import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { STATUS_COLOR, STATUS_LABEL, STATUS_ORDER, fetchEnquiries, isOpen, type Enquiry } from '@/lib/enquiries'
import { rangeBounds, rangeLabels, type RangeKey } from '@/lib/reportRange'

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : '–')

function formatDuration(ms: number) {
  const hours = ms / 3_600_000
  if (hours < 1) return `${Math.max(1, Math.round(ms / 60_000))} min`
  if (hours < 48) return `${Math.round(hours)} hr`
  return `${Math.round(hours / 24)} days`
}

export function EnquiryReport() {
  const { activeBusinessId } = useActiveBusiness()
  const [rows, setRows] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState<RangeKey>('quarter')

  useEffect(() => {
    if (!activeBusinessId) return
    let cancelled = false
    fetchEnquiries(activeBusinessId)
      .then((r) => !cancelled && setRows(r))
      .catch((err) => toast.error(`Couldn't load enquiries: ${err instanceof Error ? err.message : 'unknown error'}`))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [activeBusinessId])

  const { start, end } = useMemo(() => rangeBounds(range), [range])
  const inRange = useMemo(() => rows.filter((e) => new Date(e.created_at) >= start && new Date(e.created_at) < end), [rows, start, end])

  const stats = useMemo(() => {
    const count = (s: Enquiry['status']) => inRange.filter((e) => e.status === s).length
    const converted = count('converted')
    const unsuccessful = count('unsuccessful')
    const open = inRange.filter((e) => isOpen(e.status)).length
    const contactTimes = inRange
      .filter((e) => e.contacted_at)
      .map((e) => new Date(e.contacted_at as string).getTime() - new Date(e.created_at).getTime())
      .filter((ms) => ms >= 0)
    const avgContact = contactTimes.length ? contactTimes.reduce((a, b) => a + b, 0) / contactTimes.length : null
    return { total: inRange.length, converted, unsuccessful, open, avgContact }
  }, [inRange])

  const byMonth = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
      const inMonth = rows.filter((e) => {
        const ed = new Date(e.created_at)
        return ed.getFullYear() === d.getFullYear() && ed.getMonth() === d.getMonth()
      })
      return {
        month: d.toLocaleDateString('en-AU', { month: 'short' }),
        new: inMonth.filter((e) => e.status === 'new').length,
        contacted: inMonth.filter((e) => e.status === 'contacted').length,
        converted: inMonth.filter((e) => e.status === 'converted').length,
        unsuccessful: inMonth.filter((e) => e.status === 'unsuccessful').length,
      }
    })
  }, [rows])

  const byService = useMemo(() => {
    const map = new Map<string, { total: number; converted: number; unsuccessful: number; open: number }>()
    for (const e of inRange) {
      const key = e.service || 'General'
      const row = map.get(key) ?? { total: 0, converted: 0, unsuccessful: 0, open: 0 }
      row.total++
      if (e.status === 'converted') row.converted++
      else if (e.status === 'unsuccessful') row.unsuccessful++
      else row.open++
      map.set(key, row)
    }
    return Array.from(map.entries())
      .map(([service, v]) => ({ service, ...v }))
      .sort((a, b) => b.total - a.total)
  }, [inRange])

  const reasons = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of inRange) {
      if (e.status !== 'unsuccessful') continue
      const key = e.lost_reason || 'No reason given'
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([reason, n]) => ({ reason, n }))
      .sort((a, b) => b.n - a.n)
  }, [inRange])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const closed = stats.converted + stats.unsuccessful
  const maxReason = reasons[0]?.n ?? 0

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(rangeLabels) as RangeKey[]).map((r) => (
              <SelectItem key={r} value={r}>
                {rangeLabels[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Enquiries ({rangeLabels[range]})</p>
          <p className="mt-1 text-xl font-semibold">{stats.total}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Converted</p>
          <p className="mt-1 text-xl font-semibold text-success">{stats.converted}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Unsuccessful</p>
          <p className="mt-1 text-xl font-semibold text-muted-foreground">{stats.unsuccessful}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Win rate</p>
          <p className="mt-1 text-xl font-semibold">{pct(stats.converted, closed)}</p>
          <p className="text-[11px] text-muted-foreground">of closed · {stats.open} still open</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Avg time to contact</p>
          <p className="mt-1 text-xl font-semibold">{stats.avgContact === null ? '–' : formatDuration(stats.avgContact)}</p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Enquiries by month</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byMonth} margin={{ left: 0, right: 8 }}>
                <CartesianGrid vertical={false} stroke="hsl(214 32% 91%)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} stroke="hsl(215 16% 47%)" />
                <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="hsl(215 16% 47%)" allowDecimals={false} width={28} />
                <RechartsTooltip
                  cursor={{ fill: 'hsl(210 20% 95%)' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid hsl(214 32% 91%)', fontSize: 13 }}
                />
                {STATUS_ORDER.map((s, i) => (
                  <Bar
                    key={s}
                    dataKey={s}
                    name={STATUS_LABEL[s]}
                    stackId="a"
                    fill={STATUS_COLOR[s]}
                    maxBarSize={40}
                    radius={i === STATUS_ORDER.length - 1 ? [4, 4, 0, 0] : 0}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {STATUS_ORDER.map((s) => (
              <span key={s} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_COLOR[s] }} />
                {STATUS_LABEL[s]}
              </span>
            ))}
            <span className="text-xs text-muted-foreground">· last 6 months, by when the enquiry came in</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>By service</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {byService.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No enquiries in this period.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Won</TableHead>
                    <TableHead>Lost</TableHead>
                    <TableHead>Win rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byService.map((s) => (
                    <TableRow key={s.service}>
                      <TableCell className="font-medium">{s.service}</TableCell>
                      <TableCell className="text-muted-foreground">{s.total}</TableCell>
                      <TableCell className="text-muted-foreground">{s.converted}</TableCell>
                      <TableCell className="text-muted-foreground">{s.unsuccessful}</TableCell>
                      <TableCell className="font-medium">{pct(s.converted, s.converted + s.unsuccessful)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Why enquiries were lost</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {reasons.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No unsuccessful enquiries in this period.</p>
            ) : (
              reasons.map((r) => (
                <div key={r.reason}>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{r.reason}</span>
                    <span className="font-medium">{r.n}</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(r.n / maxReason) * 100}%` }} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
