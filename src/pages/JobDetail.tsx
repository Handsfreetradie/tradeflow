import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Pencil, MapPin, CalendarDays, Phone, Mail, Send, Zap, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EditJobPriceDialog } from '@/components/jobs/EditJobPriceDialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StatusBadge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChevronDown } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { LineItemsTable } from '@/components/shared/LineItemsTable'
import { JobCostingCard } from '@/components/jobs/JobCostingCard'
import { JobPurchaseOrdersCard } from '@/components/jobs/JobPurchaseOrdersCard'
import { JobPhotosCard } from '@/components/jobs/JobPhotosCard'
import { JobDocumentsCard } from '@/components/jobs/JobDocumentsCard'
import { openRoughInPlan } from '@/lib/api/jobDocuments'
import { JobCheckInCard } from '@/components/jobs/JobCheckInCard'
import { JobWorkflow } from '@/components/jobs/JobWorkflow'
import { ProgressClaimsCard } from '@/components/jobs/ProgressClaimsCard'
import { JobStagesCard } from '@/components/jobs/JobStagesCard'
import { CertificateOfComplianceCard } from '@/components/jobs/CertificateOfComplianceCard'
import { useJobsStore } from '@/lib/store/jobs-store'
import { useCustomersStore } from '@/lib/store/customers-store'
import { useTeamStore } from '@/lib/store/team-store'
import type { JobStatus } from '@/lib/demo-data'
import { assigneeColor, initials } from '@/lib/assigneeColors'
import { cn, formatCurrency } from '@/lib/utils'

const allStatuses: JobStatus[] = ['Scheduled', 'In Progress', 'Completed', 'On Hold', 'Cancelled']

export default function JobDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { loading, getJob, updateJobStatus, updateDueDate, setAssignees, addNote, deleteJob } = useJobsStore()
  const { getCustomer } = useCustomersStore()
  const { team } = useTeamStore()
  const [noteText, setNoteText] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [priceOpen, setPriceOpen] = useState(false)

  const job = id ? getJob(id) : undefined
  if (!loading && !job) return <Navigate to="/jobs" replace />
  if (!job) return null

  const customer = getCustomer(job.customerId)

  const removeJob = async () => {
    try {
      await deleteJob(job.id)
      toast.success(`${job.number} deleted`)
      navigate('/jobs')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to delete job')
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
        <ArrowLeft />
        Back
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-medium text-muted-foreground">{job.number}</span>
            <StatusBadge status={job.status} />
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{job.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5" />
            {job.address}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => openRoughInPlan(job.id).catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't open the rough-in plan"))}
          >
            <Zap />
            Rough-in plan in StandAId
          </Button>

          <Button variant="secondary" onClick={() => setDeleteOpen(true)}>
            <Trash2 />
            Delete
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary">
                Update status
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {allStatuses.map((status) => (
                <DropdownMenuItem key={status} disabled={status === job.status} onClick={() => updateJobStatus(job.id, status)}>
                  {status}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <JobWorkflow job={job} />

      <JobCheckInCard job={job} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        {/* On mobile this renders second, after Customer/Job Details below — those are the quick
           on-site checks (who's assigned, due date) and shouldn't need scrolling past everything
           else to reach. order-none on lg+ restores normal document order for the two-column desktop layout. */}
        <div className="order-2 space-y-6 lg:order-none">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Scope of Work</CardTitle>
              <Button variant="secondary" size="sm" onClick={() => setPriceOpen(true)}>
                <Pencil className="size-3.5" /> Edit price
              </Button>
            </CardHeader>
            <CardContent>
              <LineItemsTable lineItems={job.lineItems} gstType={job.gstType} />
            </CardContent>
          </Card>

          <JobCostingCard job={job} />

          <JobPurchaseOrdersCard job={job} />

          <JobStagesCard job={job} />

          <ProgressClaimsCard job={job} />

          <CertificateOfComplianceCard job={job} />

          <JobDocumentsCard jobId={job.id} canDelete />

          <JobPhotosCard jobId={job.id} />

          <Card>
            <CardHeader>
              <CardTitle>Activity & Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add a note about this job..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      addNote(job.id, noteText)
                      setNoteText('')
                    }
                  }}
                />
                <Button
                  variant="secondary"
                  onClick={() => {
                    addNote(job.id, noteText)
                    setNoteText('')
                  }}
                >
                  <Send />
                </Button>
              </div>

              <ul className="mt-5 space-y-4">
                {[...job.notes].reverse().map((note, i) => (
                  <li key={note.id} className="relative flex gap-3">
                    {i !== job.notes.length - 1 && (
                      <span className="absolute left-[15px] top-8 h-[calc(100%-4px)] w-px bg-border" />
                    )}
                    <div className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-muted-foreground">
                      {note.author.split(' ').map((p) => p[0]).join('')}
                    </div>
                    <div className="min-w-0 flex-1 pb-0.5">
                      <p className="text-sm">
                        {note.type === 'status_change' ? <span className="font-medium">{note.text}</span> : note.text}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {note.author} · {note.timestamp}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="order-1 space-y-6 lg:order-none">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <button
                onClick={() => navigate(`/customers/${job.customerId}`)}
                className="text-left text-sm font-medium text-primary hover:underline"
              >
                {job.customer}
              </button>
              {customer && (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <p className="flex items-center gap-2">
                    <Phone className="size-3.5 shrink-0" />
                    {customer.phone}
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="size-3.5 shrink-0" />
                    {customer.email}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="size-3.5 shrink-0" />
                    {customer.address}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Job Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-muted-foreground">Assigned to</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 hover:bg-secondary">
                      {job.assignees.length > 0 ? (
                        <span className="flex -space-x-1.5">
                          {job.assignees.map((a) => (
                            <span
                              key={a.id}
                              title={a.fullName}
                              className={cn(
                                'flex size-5 items-center justify-center rounded-full border-2 border-white text-[9px] font-semibold',
                                assigneeColor(a.fullName).bg,
                                assigneeColor(a.fullName).text
                              )}
                            >
                              {initials(a.fullName)}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {team.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">No team members yet</p>}
                    {team.map((m) => {
                      const checked = job.assignees.some((a) => a.id === m.id)
                      return (
                        <DropdownMenuCheckboxItem
                          key={m.id}
                          checked={checked}
                          onSelect={(e) => e.preventDefault()}
                          onCheckedChange={(next) => {
                            const ids = next
                              ? [...job.assignees.map((a) => a.id), m.id]
                              : job.assignees.filter((a) => a.id !== m.id).map((a) => a.id)
                            setAssignees(job.id, ids)
                          }}
                        >
                          {m.fullName}
                          {m.tradeRole && <span className="ml-1 text-muted-foreground">· {m.tradeRole}</span>}
                        </DropdownMenuCheckboxItem>
                      )
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  Due date
                </span>
                <input
                  type="date"
                  value={job.dueDate}
                  onChange={(e) => e.target.value && updateDueDate(job.id, e.target.value)}
                  className="rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-right text-sm font-medium hover:border-input hover:bg-white focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              {job.scheduledTime && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Scheduled time</span>
                  <span className="font-medium">{job.scheduledTime}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Pricing type</span>
                <span className="font-medium">{job.pricingType}</span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-muted-foreground">Contract value</span>
                <span className="font-semibold">{formatCurrency(job.value)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <EditJobPriceDialog key={priceOpen ? 'open' : 'closed'} job={job} open={priceOpen} onOpenChange={setPriceOpen} />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${job.number}?`}
        description="This permanently deletes the job and all its stages, notes, check-ins and photos. Any linked quote, invoice or expense is kept, just unlinked from this job. This can't be undone."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={removeJob}
      />
    </div>
  )
}
