export type RangeKey = 'month' | '30d' | 'quarter' | 'fy' | 'lastfy' | 'year' | 'all'

export const rangeLabels: Record<RangeKey, string> = {
  month: 'This month',
  '30d': 'Last 30 days',
  quarter: 'This quarter',
  fy: 'This financial year',
  lastfy: 'Last financial year',
  year: 'This calendar year',
  all: 'All time',
}

/** `end` is exclusive. The Australian financial year runs 1 July to 30 June. */
export function rangeBounds(range: RangeKey, now = new Date()): { start: Date; end: Date } {
  const y = now.getFullYear()
  const m = now.getMonth()
  const fyStartYear = m >= 6 ? y : y - 1
  const end = new Date(y, m, now.getDate() + 1)
  switch (range) {
    case 'month':
      return { start: new Date(y, m, 1), end }
    case '30d':
      return { start: new Date(y, m, now.getDate() - 30), end }
    case 'quarter':
      return { start: new Date(y, Math.floor(m / 3) * 3, 1), end }
    case 'fy':
      return { start: new Date(fyStartYear, 6, 1), end }
    case 'lastfy':
      return { start: new Date(fyStartYear - 1, 6, 1), end: new Date(fyStartYear, 6, 1) }
    case 'year':
      return { start: new Date(y, 0, 1), end }
    case 'all':
      return { start: new Date(2000, 0, 1), end }
  }
}
