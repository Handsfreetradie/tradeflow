import { DashboardGreeting } from '@/components/dashboard/DashboardGreeting'
import { BasDueBanner } from '@/components/reports/BasDueBanner'
import { KpiRow } from '@/components/dashboard/KpiRow'
import { JobOverviewCard } from '@/components/dashboard/JobOverviewCard'
import { EmployeePerformanceCard } from '@/components/dashboard/EmployeePerformanceCard'
import { CashFlowCard } from '@/components/dashboard/CashFlowCard'
import { InvoiceStatusCard } from '@/components/dashboard/InvoiceStatusCard'
import { RecentInvoicesCard } from '@/components/dashboard/RecentInvoicesCard'
import { QuickActionsCard } from '@/components/dashboard/QuickActionsCard'
import { EmailAlertsCard } from '@/components/dashboard/EmailAlertsCard'
import { LowStockCard } from '@/components/dashboard/LowStockCard'
import { UpcomingJobsCard } from '@/components/dashboard/UpcomingJobsCard'
import { NeedsAttentionCard } from '@/components/dashboard/NeedsAttentionCard'
import { RecentActivityCard } from '@/components/dashboard/RecentActivityCard'

export default function Dashboard() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-6 p-6">
      <DashboardGreeting />
      <BasDueBanner />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="min-w-0 space-y-6">
          <KpiRow />
          <NeedsAttentionCard />
          <JobOverviewCard />
          <div className="flex flex-col gap-6 lg:flex-row">
            <CashFlowCard />
            <InvoiceStatusCard />
          </div>
          <EmployeePerformanceCard />
          <div className="flex flex-col gap-6 lg:flex-row">
            <RecentInvoicesCard />
            <QuickActionsCard />
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <LowStockCard />
          <EmailAlertsCard />
          <UpcomingJobsCard />
          <RecentActivityCard />
        </div>
      </div>
    </div>
  )
}
