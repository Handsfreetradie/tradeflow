import { toast } from 'sonner'

type Result = PromiseLike<{ data: unknown; error: { message: string } | null }>

/** The database hands back at most this many rows per request, and silently drops the rest. */
const PAGE_SIZE = 1000
/** Ids travel in the web address, which has a length limit — so ask about this many jobs at a time. */
const ID_CHUNK = 100

/** Reads every row, a page at a time. Give the query a fixed order (finish with `id`) so pages can't overlap. */
export async function fetchAll<T>(page: (from: number, to: number) => Result): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) return rows
  }
}

/** Same, for rows belonging to a long list of parents (e.g. every cost on every job). */
export async function fetchAllIn<T>(ids: string[], page: (ids: string[], from: number, to: number) => Result): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += ID_CHUNK) chunks.push(ids.slice(i, i + ID_CHUNK))
  const results = await Promise.all(chunks.map((chunk) => fetchAll<T>((from, to) => page(chunk, from, to))))
  return results.flat()
}

/** One message however many lists failed — an empty screen must never pass for "you have no invoices". */
export function reportLoadError(error: unknown) {
  console.error('Failed to load data', error)
  // The employee screens already say "Offline" and show their saved copy.
  if (!navigator.onLine && window.location.pathname.startsWith('/field')) return
  toast.error("Couldn't load everything", {
    id: 'load-error',
    description: 'Some of your data is missing from the screen. Check your connection and reload.',
    duration: Infinity,
    action: { label: 'Reload', onClick: () => window.location.reload() },
  })
}
