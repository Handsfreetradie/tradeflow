import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/lib/database.types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { useOnline } from '@/lib/offline/online'
import { getCachedJobs, setCachedJobs } from '@/lib/offline/db'
import { fetchAll, fetchAllIn, reportLoadError } from '@/lib/fetchAll'
import { enqueue, usePendingSyncCount } from '@/lib/offline/queue'
import { flushQueue } from '@/lib/offline/flush'
import type { JobCheckIn, JobNote, JobStage, JobStatus } from '@/lib/demo-data'

export interface FieldLineItem {
  id: string
  description: string
  qty: number
}

export interface FieldCrewMember {
  employeeId: string
  fullName: string
  tradeRole: string
  onSite: boolean
  checkInAt?: string
}

export interface NewFieldJobCostInput {
  description: string
  category: 'Materials' | 'Labour' | 'Subcontractor' | 'Other'
  amount: number
  supplier?: string
  receiptStoragePath?: string
  signatureDataUrl: string
}

export interface NewMaterialItem {
  /** From the materials list. Leave unset for an item typed in that isn't on the list. */
  productId?: string
  name?: string
  unit?: string
  qty: number
}

export interface JobMaterial {
  id: string
  description: string
  needsPricing: boolean
  loggedByEmployeeId: string | null
  loggedByName: string
  createdAt: string
}

export interface JoinableJob {
  id: string
  number: string
  title: string
  address: string
  scheduledTime?: string
  status: JobStatus
}

export type FieldJobStage = Omit<JobStage, 'claimAmount' | 'claimedInvoiceId'>

export interface FieldJob {
  id: string
  number: string
  title: string
  customerId: string
  customerName: string
  customerContact: string
  customerPhone: string
  address: string
  status: JobStatus
  dueDate: string
  scheduledTime?: string
  lineItems: FieldLineItem[]
  notes: JobNote[]
  checkIns: JobCheckIn[]
  crew: FieldCrewMember[]
  /** Never carries claim amounts — employees don't see pricing. */
  stages: FieldJobStage[]
}

interface FieldJobsContextValue {
  jobs: FieldJob[]
  loading: boolean
  offline: boolean
  pendingSyncCount: number
  joinableJobs: JoinableJob[]
  getJob: (id: string) => FieldJob | undefined
  addNote: (id: string, text: string) => Promise<void>
  startJob: (id: string) => Promise<void>
  finishJob: (id: string, note?: string, blocked?: boolean) => Promise<void>
  addMaterials: (jobId: string, items: NewMaterialItem[]) => Promise<void>
  listJobMaterials: (jobId: string) => Promise<JobMaterial[]>
  removeMaterial: (costId: string) => Promise<void>
  /** Add a missed session (no checkinId) or correct one of your own. Always flagged for the office. */
  setJobTime: (jobId: string, input: { checkIn: string; checkOut: string | null; note: string; checkinId?: string }) => Promise<void>
  updateStage: (stageId: string, jobId: string, patch: { complete?: boolean; notes?: string }) => Promise<void>
  addJobCost: (jobId: string, input: NewFieldJobCostInput) => Promise<void>
  joinJob: (jobId: string) => Promise<void>
  leaveJob: (jobId: string) => Promise<void>
  refresh: () => void
}

const FieldJobsContext = createContext<FieldJobsContextValue | null>(null)

function formatTimestamp(iso: string) {
  return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
}

type Views = Database['public']['Views']
type Tables = Database['public']['Tables']
type JobRow = Views['jobs_field_view']['Row']
type CustomerRow = Views['customers_field_view']['Row']
type LineItemRow = Views['job_line_items_field_view']['Row']
type NoteRow = Tables['job_notes']['Row']
type CheckinRow = Tables['job_checkins']['Row']
type StageRow = Pick<Tables['job_stages']['Row'], 'id' | 'job_id' | 'name' | 'target_date' | 'notes' | 'status' | 'completed_at' | 'sort_order'>

const STAGE_COLUMNS = 'id, job_id, name, target_date, notes, status, completed_at, sort_order'

/** Reads the price-free view. Falls back to the same columns on the table until 20261226_hide_stage_prices.sql has been run. */
async function loadStages(jobIds: string[]): Promise<StageRow[]> {
  const probe = await supabase.from('job_stages_field_view').select('id').limit(1)
  if (probe.error && probe.error.code !== 'PGRST205' && probe.error.code !== '42P01') throw new Error(probe.error.message)
  return fetchAllIn<StageRow>(jobIds, (ids, from, to) =>
    probe.error
      ? supabase.from('job_stages').select(STAGE_COLUMNS).in('job_id', ids).order('sort_order').order('id').range(from, to)
      : supabase.from('job_stages_field_view').select(STAGE_COLUMNS).in('job_id', ids).order('sort_order').order('id').range(from, to)
  )
}

export function FieldJobsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const { activeBusinessId } = useActiveBusiness()
  const online = useOnline()
  const pendingSyncCount = usePendingSyncCount()
  const [jobs, setJobs] = useState<FieldJob[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [joinableJobs, setJoinableJobs] = useState<JoinableJob[]>([])

  const load = useCallback(async () => {
    if (!activeBusinessId) return
    setLoading(true)
    try {
      if (!navigator.onLine) throw new Error('offline')

      const jobRows = await fetchAll<JobRow>((from, to) =>
        supabase.from('jobs_field_view').select('*').eq('business_id', activeBusinessId).order('due_date').order('id').range(from, to)
      )
      const jobIds = (jobRows ?? []).map((j) => j.id).filter((id): id is string => !!id)
      if (jobIds.length === 0) {
        setJobs([])
        await setCachedJobs(activeBusinessId, [])
        setLoading(false)
        return
      }

      // Any failure throws, so a half-loaded list never replaces the good copy saved for offline use.
      const [customerRows, lineItemRows, noteRows, checkinRows, crewRows, stageRows] = await Promise.all([
        fetchAll<CustomerRow>((from, to) => supabase.from('customers_field_view').select('*').eq('business_id', activeBusinessId).order('id').range(from, to)),
        fetchAllIn<LineItemRow>(jobIds, (ids, from, to) => supabase.from('job_line_items_field_view').select('*').in('job_id', ids).order('sort_order').order('id').range(from, to)),
        fetchAllIn<NoteRow>(jobIds, (ids, from, to) => supabase.from('job_notes').select('*').in('job_id', ids).order('created_at').order('id').range(from, to)),
        fetchAllIn<CheckinRow>(jobIds, (ids, from, to) => supabase.from('job_checkins').select('*').in('job_id', ids).order('check_in').order('id').range(from, to)),
        supabase.rpc('get_job_crew', { p_job_ids: jobIds }).then(({ data, error }) => {
          if (error) throw new Error(error.message)
          return data ?? []
        }),
        loadStages(jobIds),
      ])

      const crewByJob = new Map<string, FieldCrewMember[]>()
      const crewNameById = new Map<string, string>()
      for (const c of crewRows ?? []) {
        crewNameById.set(c.employee_id, c.full_name)
        const arr = crewByJob.get(c.job_id) ?? []
        arr.push({ employeeId: c.employee_id, fullName: c.full_name, tradeRole: c.trade_role ?? '', onSite: c.on_site ?? false, checkInAt: c.check_in ?? undefined })
        crewByJob.set(c.job_id, arr)
      }

      const customersById = new Map((customerRows ?? []).map((c) => [c.id as string, c]))
      const lineItemsByJob = new Map<string, FieldLineItem[]>()
      for (const li of lineItemRows ?? []) {
        if (!li.job_id) continue
        const arr = lineItemsByJob.get(li.job_id) ?? []
        arr.push({ id: li.id!, description: li.description ?? '', qty: li.qty ?? 1 })
        lineItemsByJob.set(li.job_id, arr)
      }
      const notesByJob = new Map<string, JobNote[]>()
      for (const n of noteRows ?? []) {
        const arr = notesByJob.get(n.job_id) ?? []
        arr.push({ id: n.id, type: n.type as JobNote['type'], author: n.author_name, text: n.text, timestamp: formatTimestamp(n.created_at) })
        notesByJob.set(n.job_id, arr)
      }
      const checkinsByJob = new Map<string, JobCheckIn[]>()
      for (const ci of checkinRows ?? []) {
        const arr = checkinsByJob.get(ci.job_id) ?? []
        arr.push({
          id: ci.id,
          employeeId: ci.employee_id,
          employeeName: crewNameById.get(ci.employee_id) ?? 'Employee',
          checkIn: ci.check_in,
          checkOut: ci.check_out,
          note: ci.note ?? undefined,
          enteredManually: ci.entered_manually,
          editedAt: ci.edited_at ?? undefined,
          editNote: ci.edit_note ?? undefined,
        })
        checkinsByJob.set(ci.job_id, arr)
      }
      const stagesByJob = new Map<string, FieldJobStage[]>()
      for (const s of stageRows ?? []) {
        const arr = stagesByJob.get(s.job_id) ?? []
        arr.push({
          id: s.id,
          name: s.name,
          targetDate: s.target_date ?? undefined,
          notes: s.notes,
          status: s.status as FieldJobStage['status'],
          completedAt: s.completed_at ?? undefined,
          sortOrder: s.sort_order,
        })
        stagesByJob.set(s.job_id, arr)
      }

      const assembled: FieldJob[] = (jobRows ?? []).map((row) => {
        const customer = row.customer_id ? customersById.get(row.customer_id) : undefined
        return {
          id: row.id!,
          number: row.number ?? '',
          title: row.title ?? '',
          customerId: row.customer_id ?? '',
          customerName: customer?.name ?? '',
          customerContact: customer?.contact ?? '',
          customerPhone: customer?.phone ?? '',
          address: row.address ?? customer?.address ?? '',
          status: (row.status as JobStatus) ?? 'Scheduled',
          dueDate: row.due_date ?? '',
          scheduledTime: row.scheduled_time ?? undefined,
          lineItems: lineItemsByJob.get(row.id!) ?? [],
          notes: notesByJob.get(row.id!) ?? [],
          checkIns: checkinsByJob.get(row.id!) ?? [],
          crew: crewByJob.get(row.id!) ?? [],
          stages: stagesByJob.get(row.id!) ?? [],
        }
      })
      setJobs(assembled)
      await setCachedJobs(activeBusinessId, assembled)
    } catch (e) {
      const cached = await getCachedJobs(activeBusinessId)
      setJobs(cached ?? [])
      if (navigator.onLine && !cached) reportLoadError(e)
    } finally {
      setLoading(false)
    }
  }, [activeBusinessId])

  const loadJoinable = useCallback(async () => {
    if (!navigator.onLine) return
    const { data, error } = await supabase.rpc('get_joinable_jobs', { p_business_id: activeBusinessId ?? undefined })
    if (error || !data) return
    setJoinableJobs(
      data.map((row) => ({
        id: row.id,
        number: row.number,
        title: row.title,
        address: row.address ?? '',
        scheduledTime: row.scheduled_time ?? undefined,
        status: row.status as JobStatus,
      }))
    )
  }, [activeBusinessId])

  useEffect(() => {
    if (session) load()
  }, [session, tick, load])

  useEffect(() => {
    if (session) loadJoinable()
  }, [session, tick, loadJoinable])

  useEffect(() => {
    if (!session || !online) return
    flushQueue().then(() => load())
  }, [session, online, load])

  const getJob = useCallback((id: string) => jobs.find((j) => j.id === id), [jobs])
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  /** Changes made with no signal also go into the saved copy, so reopening the app still shows them. */
  const updateOffline = useCallback(
    (change: (prev: FieldJob[]) => FieldJob[]) => {
      setJobs((prev) => {
        const next = change(prev)
        if (activeBusinessId) setCachedJobs(activeBusinessId, next).catch((e) => console.error('Could not save offline changes', e))
        return next
      })
    },
    [activeBusinessId]
  )

  const addNote = useCallback(
    async (id: string, text: string) => {
      const trimmed = text.trim()
      if (!trimmed || !session) return
      const authorName = (session.user.user_metadata?.full_name as string) ?? 'Employee'

      if (!navigator.onLine) {
        updateOffline((prev) =>
          prev.map((j) =>
            j.id === id
              ? { ...j, notes: [...j.notes, { id: `pending-${crypto.randomUUID()}`, type: 'note', author: authorName, text: trimmed, timestamp: 'Pending sync' }] }
              : j
          )
        )
        await enqueue({ kind: 'add_note', jobId: id, text: trimmed, authorName })
        return
      }

      const { error } = await supabase
        .from('job_notes')
        .insert({ job_id: id, type: 'note', author_id: session.user.id, author_name: authorName, text: trimmed })
      if (error) throw new Error(error.message)
      refresh()
    },
    [session, refresh, updateOffline]
  )

  const startJob = useCallback(
    async (id: string) => {
      if (!navigator.onLine) {
        const nowIso = new Date().toISOString()
        updateOffline((prev) =>
          prev.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: j.status === 'Scheduled' ? 'In Progress' : j.status,
                  checkIns: [
                    ...j.checkIns,
                    { id: `pending-${crypto.randomUUID()}`, employeeId: session?.user.id ?? '', employeeName: 'You', checkIn: nowIso, checkOut: null },
                  ],
                }
              : j
          )
        )
        await enqueue({ kind: 'start_job', jobId: id, at: nowIso })
        return
      }
      const { error } = await supabase.rpc('employee_start_job', { p_job_id: id })
      if (error) throw new Error(error.message)
      refresh()
    },
    [session, refresh, updateOffline]
  )

  const setJobTime = useCallback(
    async (jobId: string, input: { checkIn: string; checkOut: string | null; note: string; checkinId?: string }) => {
      if (!navigator.onLine) throw new Error('You need a connection to change your time — try again when you have signal')
      const { error } = await supabase.rpc('employee_set_job_time', {
        p_job_id: jobId,
        p_check_in: input.checkIn,
        p_check_out: input.checkOut as string,
        p_note: input.note,
        p_checkin_id: input.checkinId,
      })
      if (error) throw new Error(error.message)
      refresh()
    },
    [refresh]
  )

  const finishJob = useCallback(
    async (id: string, note?: string, blocked?: boolean) => {
      if (!navigator.onLine) {
        const nowIso = new Date().toISOString()
        updateOffline((prev) =>
          prev.map((j) => {
            if (j.id !== id) return j
            const checkIns = [...j.checkIns]
            const openIdx = [...checkIns].reverse().findIndex((c) => c.employeeId === session?.user.id && c.checkOut === null)
            if (openIdx !== -1) {
              const realIdx = checkIns.length - 1 - openIdx
              checkIns[realIdx] = { ...checkIns[realIdx], checkOut: nowIso, note: note ?? checkIns[realIdx].note }
            }
            return { ...j, checkIns }
          })
        )
        await enqueue({ kind: 'finish_job', jobId: id, note, blocked: blocked ?? false, at: nowIso })
        return
      }
      const { error } = await supabase.rpc('employee_finish_job', { p_job_id: id, p_note: note ?? undefined, p_blocked: blocked ?? false })
      if (error) throw new Error(error.message)
      refresh()
    },
    [session, refresh, updateOffline]
  )

  const updateStage = useCallback(
    async (stageId: string, jobId: string, patch: { complete?: boolean; notes?: string }) => {
      if (!navigator.onLine) {
        updateOffline((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  stages: j.stages.map((s) =>
                    s.id === stageId
                      ? {
                          ...s,
                          status: patch.complete === undefined ? s.status : patch.complete ? 'complete' : 'pending',
                          completedAt: patch.complete === undefined ? s.completedAt : patch.complete ? new Date().toISOString() : undefined,
                          notes: patch.notes ?? s.notes,
                        }
                      : s
                  ),
                }
              : j
          )
        )
        await enqueue({ kind: 'update_stage', stageId, jobId, complete: patch.complete, notes: patch.notes })
        return
      }
      const { error } = await supabase.rpc('employee_update_stage', { p_stage_id: stageId, p_complete: patch.complete, p_notes: patch.notes })
      if (error) throw new Error(error.message)
      refresh()
    },
    [refresh, updateOffline]
  )

  const addJobCost = useCallback(async (jobId: string, input: NewFieldJobCostInput) => {
    const { error } = await supabase.rpc('employee_add_job_cost', {
      p_job_id: jobId,
      p_description: input.description,
      p_category: input.category,
      p_amount: input.amount,
      // The generated RPC arg types don't model nullable text params — null is valid at runtime.
      p_supplier: (input.supplier ?? null) as string,
      p_receipt_storage_path: (input.receiptStoragePath ?? null) as string,
      p_signature_data_url: input.signatureDataUrl,
    })
    if (error) throw new Error(error.message)
  }, [])

  const joinJob = useCallback(
    async (jobId: string) => {
      const { error } = await supabase.rpc('employee_join_job', { p_job_id: jobId })
      if (error) throw new Error(error.message)
      // Wait for the fresh job list (now including this job) before the caller navigates to it —
      // otherwise the detail page renders before the store knows the job exists.
      await load()
      loadJoinable()
    },
    [load, loadJoinable]
  )

  const addMaterials = useCallback(async (jobId: string, items: NewMaterialItem[]) => {
    if (!navigator.onLine) throw new Error('You need a connection to add materials — try again when you have signal')
    const { error } = await supabase.rpc('employee_add_job_materials', {
      p_job_id: jobId,
      p_items: items.map((i) => ({ product_id: i.productId ?? null, name: i.name ?? null, unit: i.unit ?? null, qty: i.qty })),
    })
    if (error) throw new Error(error.message)
  }, [])

  const listJobMaterials = useCallback(async (jobId: string): Promise<JobMaterial[]> => {
    const { data, error } = await supabase.rpc('employee_job_materials', { p_job_id: jobId })
    if (error) throw new Error(error.message)
    return (data ?? []).map((m) => ({
      id: m.id,
      description: m.description,
      needsPricing: m.needs_pricing,
      loggedByEmployeeId: m.logged_by_employee_id,
      loggedByName: m.logged_by_employee_name ?? 'Employee',
      createdAt: m.created_at,
    }))
  }, [])

  const removeMaterial = useCallback(async (costId: string) => {
    const { error } = await supabase.rpc('employee_remove_job_material', { p_cost_id: costId })
    if (error) throw new Error(error.message)
  }, [])

  const leaveJob = useCallback(
    async (jobId: string) => {
      const { error } = await supabase.rpc('employee_leave_job', { p_job_id: jobId })
      if (error) throw new Error(error.message)
      await load()
      loadJoinable()
    },
    [load, loadJoinable]
  )

  const value = useMemo(
    () => ({
      jobs,
      loading,
      offline: !online,
      pendingSyncCount,
      joinableJobs,
      getJob,
      addNote,
      startJob,
      finishJob,
      setJobTime,
      addMaterials,
      listJobMaterials,
      removeMaterial,
      updateStage,
      addJobCost,
      joinJob,
      leaveJob,
      refresh,
    }),
    [jobs, loading, online, pendingSyncCount, joinableJobs, getJob, addNote, startJob, finishJob, setJobTime, addMaterials, listJobMaterials, removeMaterial, updateStage, addJobCost, joinJob, leaveJob, refresh]
  )

  return <FieldJobsContext.Provider value={value}>{children}</FieldJobsContext.Provider>
}

export function useFieldJobsStore() {
  const ctx = useContext(FieldJobsContext)
  if (!ctx) throw new Error('useFieldJobsStore must be used within FieldJobsProvider')
  return ctx
}
