import { supabase } from '@/lib/supabase'
import { uploadJobPhoto } from '@/lib/api/jobPhotos'
import { getQueueSnapshot, dequeue, type QueuedAction } from './queue'
import { getPhotoBlob, deletePhotoBlob } from './db'

export const SYNCED_EVENT = 'tradeflow:offline-synced'

let flushing = false

/** Replays queued offline actions against Supabase in order, stopping at the first failure so later actions can't jump ahead of one still pending (e.g. finish_job before its start_job). */
export async function flushQueue(): Promise<void> {
  if (flushing || !navigator.onLine) return
  flushing = true
  try {
    const queue = await getQueueSnapshot()
    let synced = 0
    for (const action of queue) {
      const ok = await runAction(action)
      if (!ok) break
      await dequeue(action.id)
      synced++
    }
    if (synced > 0) window.dispatchEvent(new Event(SYNCED_EVENT))
  } finally {
    flushing = false
  }
}

const OFFLINE_NOTE = 'Recorded with no signal — times are from the phone'

/** The start/finish functions stamp "now", which for a replayed action is when signal came back, not when the
 * work happened. Put the real time in. The session itself is already saved, so if this part fails, leave a note
 * for the office rather than failing the action and starting the job twice. */
async function applyRealTime(jobId: string, authorName: string, checkinId: string, checkIn: string, checkOut: string | null, label: string, at: string) {
  const valid = checkOut === null || new Date(checkOut) > new Date(checkIn)
  if (valid) {
    const { error } = await supabase.rpc('employee_set_job_time', {
      p_job_id: jobId,
      p_check_in: checkIn,
      p_check_out: checkOut as string,
      p_note: OFFLINE_NOTE,
      p_checkin_id: checkinId,
    })
    if (!error) return
    console.error('Could not set the real time on an offline session', error)
  }
  const { data: sessionData } = await supabase.auth.getSession()
  const when = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at))
  await supabase.from('job_notes').insert({
    job_id: jobId,
    type: 'note',
    author_id: sessionData.session?.user.id ?? '',
    author_name: authorName,
    text: `${label} ${when} with no signal. The logged time is when the phone reconnected, so it needs correcting.`,
  })
}

async function currentName(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  return (data.session?.user.user_metadata?.full_name as string) ?? 'Employee'
}

async function runAction(action: QueuedAction): Promise<boolean> {
  try {
    switch (action.kind) {
      case 'start_job': {
        const { data, error } = await supabase.rpc('employee_start_job', { p_job_id: action.jobId })
        if (error) throw new Error(error.message)
        if (action.at && data) await applyRealTime(action.jobId, await currentName(), data.id, action.at, null, 'Started', action.at)
        return true
      }
      case 'finish_job': {
        const { data, error } = await supabase.rpc('employee_finish_job', {
          p_job_id: action.jobId,
          p_note: action.note,
          p_blocked: action.blocked,
        })
        if (error) throw new Error(error.message)
        if (action.at && data) await applyRealTime(action.jobId, await currentName(), data.id, data.check_in, action.at, 'Finished', action.at)
        return true
      }
      case 'add_note': {
        const { data: sessionData } = await supabase.auth.getSession()
        const { error } = await supabase.from('job_notes').insert({
          job_id: action.jobId,
          type: 'note',
          author_id: sessionData.session?.user.id ?? '',
          author_name: action.authorName,
          text: action.text,
        })
        if (error) throw new Error(error.message)
        return true
      }
      case 'upload_photo': {
        const blob = await getPhotoBlob(action.blobKey)
        if (blob) {
          const file = new File([blob], action.fileName, { type: action.mimeType })
          await uploadJobPhoto(action.jobId, file)
        }
        await deletePhotoBlob(action.blobKey)
        return true
      }
      case 'update_stage': {
        const { error } = await supabase.rpc('employee_update_stage', {
          p_stage_id: action.stageId,
          p_complete: action.complete,
          p_notes: action.notes,
        })
        if (error) throw new Error(error.message)
        return true
      }
    }
  } catch (e) {
    console.error('Failed to sync offline action', action, e)
    return false
  }
}
