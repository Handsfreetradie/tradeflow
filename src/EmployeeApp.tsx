import { Route, Routes } from 'react-router-dom'
import { FieldShell } from '@/components/field/FieldShell'
import { lazyPage } from '@/lib/lazyPage'
import { FieldJobsProvider } from '@/lib/store/field-jobs-store'
import { BusinessSettingsProvider } from '@/lib/store/business-settings-store'
import NotFound from '@/pages/NotFound'

const FieldToday = lazyPage(() => import('@/pages/field/FieldToday'))
const FieldJobs = lazyPage(() => import('@/pages/field/FieldJobs'))
const FieldJobDetail = lazyPage(() => import('@/pages/field/FieldJobDetail'))
const FieldLeave = lazyPage(() => import('@/pages/field/FieldLeave'))
const FieldFindJob = lazyPage(() => import('@/pages/field/FieldFindJob'))

export default function EmployeeApp() {
  return (
    <BusinessSettingsProvider>
      <FieldJobsProvider>
        <Routes>
          <Route element={<FieldShell />}>
            <Route index element={<FieldToday />} />
            <Route path="jobs" element={<FieldJobs />} />
            <Route path="jobs/:id" element={<FieldJobDetail />} />
            <Route path="find-job" element={<FieldFindJob />} />
            <Route path="leave" element={<FieldLeave />} />
            <Route path="*" element={<NotFound home="/field" />} />
          </Route>
        </Routes>
      </FieldJobsProvider>
    </BusinessSettingsProvider>
  )
}
