import { Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { ActiveBusinessProvider, BusinessScope } from '@/lib/auth/ActiveBusinessProvider'
import { RequireRole } from '@/components/auth/RequireRole'
import { TeamProvider } from '@/lib/store/team-store'
import { LeaveProvider } from '@/lib/store/leave-store'
import { OnCallProvider } from '@/lib/store/on-call-store'
import { lazyPage } from '@/lib/lazyPage'
import Login from '@/pages/auth/Login'
import Setup from '@/pages/auth/Setup'
import AcceptInvite from '@/pages/auth/AcceptInvite'

const OwnerApp = lazyPage(() => import('@/OwnerApp'))
const EmployeeApp = lazyPage(() => import('@/EmployeeApp'))

/** Everything behind a login, plus the login screens themselves. */
export default function SignedInApp() {
  return (
    <AuthProvider>
      <ActiveBusinessProvider>
        <BusinessScope>
          <TeamProvider>
            <LeaveProvider>
              <OnCallProvider>
                <Routes>
                  <Route path="/auth/login" element={<Login />} />
                  <Route path="/auth/setup" element={<Setup />} />
                  <Route path="/auth/accept-invite" element={<AcceptInvite />} />
                  <Route
                    path="/field/*"
                    element={
                      <RequireRole role="employee">
                        <EmployeeApp />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/*"
                    element={
                      <RequireRole role="owner">
                        <OwnerApp />
                      </RequireRole>
                    }
                  />
                </Routes>
              </OnCallProvider>
            </LeaveProvider>
          </TeamProvider>
        </BusinessScope>
      </ActiveBusinessProvider>
    </AuthProvider>
  )
}
