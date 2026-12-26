import type { FieldJob } from '@/lib/store/field-jobs-store'

/** Free-text scheduled times (e.g. "9:00 AM – 11:00 AM") sort by their start time; jobs with no time go last. */
function timeSortValue(scheduledTime?: string) {
  if (!scheduledTime) return Number.POSITIVE_INFINITY
  const start = scheduledTime.split(/[-–—]/)[0].trim()
  const parsed = new Date(`2000-01-01 ${start}`)
  return Number.isNaN(parsed.getTime()) ? Number.POSITIVE_INFINITY : parsed.getTime()
}

export function isUnfinished(job: FieldJob) {
  return job.status !== 'Completed' && job.status !== 'Cancelled'
}

/** Its day has passed (or it never had one) and it still isn't done — it must stay on someone's list. */
export function isCarriedOver(job: FieldJob, todayKey: string) {
  return isUnfinished(job) && job.dueDate < todayKey
}

export function byDateThenTime(a: FieldJob, b: FieldJob) {
  const dates = a.dueDate.localeCompare(b.dueDate)
  if (dates !== 0) return dates
  const [x, y] = [timeSortValue(a.scheduledTime), timeSortValue(b.scheduledTime)]
  return x === y ? 0 : x - y
}
