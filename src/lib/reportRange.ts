export type RangeKey = 'month' | '30d' | 'quarter' | 'year' | 'all'

export const rangeLabels: Record<RangeKey, string> = {
  month: 'This month',
  '30d': 'Last 30 days',
  quarter: 'This quarter',
  year: 'This year',
  all: 'All time',
}

export function rangeStart(range: RangeKey): Date {
  const now = new Date()
  switch (range) {
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    case '30d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 30)
      return d
    }
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3)
      return new Date(now.getFullYear(), q * 3, 1)
    }
    case 'year':
      return new Date(now.getFullYear(), 0, 1)
    case 'all':
      return new Date(2000, 0, 1)
  }
}
