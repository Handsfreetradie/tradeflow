import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Briefcase, FileSpreadsheet, FileText, Receipt, Search, Users, type LucideIcon } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { NAV_ITEMS } from '@/lib/navItems'
import { useCustomersStore } from '@/lib/store/customers-store'
import { useExpensesStore } from '@/lib/store/expenses-store'
import { useInvoicesStore, invoiceTotal } from '@/lib/store/invoices-store'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useQuotesStore, quoteTotal } from '@/lib/store/quotes-store'
import { cn, formatMoney } from '@/lib/utils'

interface Hit {
  key: string
  group: string
  icon: LucideIcon
  title: string
  detail: string
  to: string
}

const PER_GROUP = 5

/** Every word typed has to appear somewhere, in any order: "smith board" finds "Switchboard — Smith". */
function matcher(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return (...fields: (string | undefined)[]) => {
    const text = fields.join(' ').toLowerCase()
    const digits = text.replace(/\D/g, '')
    // Phone numbers are saved with and without spaces, so compare long numbers digit by digit too.
    return words.every((w) => text.includes(w) || (/^\d{4,}$/.test(w) && digits.includes(w)))
  }
}

function SearchPanel({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate()
  const { jobs } = useJobsStore()
  const { customers } = useCustomersStore()
  const { quotes } = useQuotesStore()
  const { invoices } = useInvoicesStore()
  const { expenses } = useExpensesStore()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const hits = useMemo<Hit[]>(() => {
    const q = query.trim()
    const pages = NAV_ITEMS.map((n) => ({ key: `page-${n.key}`, group: 'Go to', icon: n.icon, title: n.label, detail: '', to: n.to }))
    if (!q) return pages
    const match = matcher(q)
    return [
      ...customers
        .filter((c) => match(c.name, c.contact, c.phone, c.email, c.address))
        .slice(0, PER_GROUP)
        .map((c) => ({ key: c.id, group: 'Customers', icon: Users, title: c.name, detail: [c.phone, c.address].filter(Boolean).join(' · '), to: `/customers/${c.id}` })),
      ...jobs
        .filter((j) => match(j.number, j.title, j.customer, j.address))
        .slice(0, PER_GROUP)
        .map((j) => ({ key: j.id, group: 'Jobs', icon: Briefcase, title: j.title, detail: `${j.number} · ${j.customer} · ${j.status}`, to: `/jobs/${j.id}` })),
      ...invoices
        .filter((i) => match(i.number, i.customer, invoiceTotal(i).toFixed(2)))
        .slice(0, PER_GROUP)
        .map((i) => ({ key: i.id, group: 'Invoices', icon: FileText, title: `${i.number} — ${i.customer}`, detail: `${formatMoney(invoiceTotal(i))} · ${i.status}`, to: `/invoices/${i.id}` })),
      ...quotes
        .filter((i) => match(i.number, i.customer, quoteTotal(i).toFixed(2)))
        .slice(0, PER_GROUP)
        .map((i) => ({ key: i.id, group: 'Quotes', icon: FileSpreadsheet, title: `${i.number} — ${i.customer}`, detail: `${formatMoney(quoteTotal(i))} · ${i.status}`, to: `/quotes/${i.id}` })),
      ...expenses
        .filter((e) => match(e.description, e.supplier, e.amount.toFixed(2)))
        .slice(0, PER_GROUP)
        .map((e) => ({ key: e.id, group: 'Expenses', icon: Receipt, title: e.description, detail: [e.supplier, formatMoney(e.amount)].filter(Boolean).join(' · '), to: `/expenses/${e.id}/edit` })),
      ...pages.filter((p) => match(p.title)),
    ]
  }, [query, customers, jobs, invoices, quotes, expenses])

  const open = (hit: Hit) => {
    onDone()
    navigate(hit.to)
  }

  useEffect(() => {
    document.getElementById(`search-hit-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4 pr-12">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={hits[active] ? `search-hit-${active}` : undefined}
          aria-label="Search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, hits.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && hits[active]) {
              e.preventDefault()
              open(hits[active])
            }
          }}
          placeholder="Name, phone, address, invoice number or amount"
          // 16px text on phones — anything smaller makes an iPhone zoom the whole page in.
          className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>
      <div id="search-results" role="listbox" aria-label="Results" className="max-h-[60vh] overflow-y-auto p-2">
        {hits.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">Nothing matches “{query.trim()}”</p>}
        {hits.map((hit, i) => (
          <div key={`${hit.group}-${hit.key}`} role="presentation">
            {hits[i - 1]?.group !== hit.group && <p className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{hit.group}</p>}
            <button
              id={`search-hit-${i}`}
              role="option"
              aria-selected={i === active}
              tabIndex={-1}
              onMouseMove={() => setActive(i)}
              onClick={() => open(hit)}
              className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left', i === active && 'bg-secondary')}
            >
              <hit.icon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{hit.title}</span>
                {hit.detail && <span className="block truncate text-xs text-muted-foreground">{hit.detail}</span>}
              </span>
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

/** The search box in the header. Opens with a click, or ⌘K / Ctrl+K from anywhere. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-10 w-full min-w-0 max-w-md items-center gap-2.5 rounded-lg border border-input bg-white px-3 text-left text-sm text-muted-foreground shadow-subtle transition-colors hover:border-muted-foreground/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="size-4 shrink-0" />
        <span className="flex-1 truncate">
          Search<span className="hidden sm:inline"> jobs, invoices, customers...</span>
        </span>
        <kbd className="hidden rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-medium sm:block">⌘K</kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="top-[8vh] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Search TradeFlow</DialogTitle>
          <SearchPanel onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}
