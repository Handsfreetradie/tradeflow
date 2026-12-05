import { Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { ActiveBusinessProvider, BusinessScope } from '@/lib/auth/ActiveBusinessProvider'
import { RequireRole } from '@/components/auth/RequireRole'
import { JobsProvider } from '@/lib/store/jobs-store'
import { CustomersProvider } from '@/lib/store/customers-store'
import { QuotesProvider } from '@/lib/store/quotes-store'
import { InvoicesProvider } from '@/lib/store/invoices-store'
import { ExpensesProvider } from '@/lib/store/expenses-store'
import { TripsProvider } from '@/lib/store/trips-store'
import { PurchaseOrdersProvider } from '@/lib/store/purchase-orders-store'
import { BasPeriodsProvider } from '@/lib/store/bas-periods-store'
import { TeamProvider } from '@/lib/store/team-store'
import { LeaveProvider } from '@/lib/store/leave-store'
import { OnCallProvider } from '@/lib/store/on-call-store'
import { FieldJobsProvider } from '@/lib/store/field-jobs-store'
import { BusinessSettingsProvider } from '@/lib/store/business-settings-store'
import { NotificationsProvider } from '@/lib/store/notifications-store'
import { ProductsProvider } from '@/lib/store/products-store'
import { StockProvider } from '@/lib/store/stock-store'
import Login from '@/pages/auth/Login'
import Setup from '@/pages/auth/Setup'
import AcceptInvite from '@/pages/auth/AcceptInvite'
import InvoicePublic from '@/pages/InvoicePublic'
import QuotePublic from '@/pages/QuotePublic'
import Dashboard from '@/pages/Dashboard'
import JobsList from '@/pages/JobsList'
import JobDetail from '@/pages/JobDetail'
import JobNew from '@/pages/JobNew'
import CustomersList from '@/pages/CustomersList'
import CustomerDetail from '@/pages/CustomerDetail'
import CustomerNew from '@/pages/CustomerNew'
import QuotesList from '@/pages/QuotesList'
import QuoteDetail from '@/pages/QuoteDetail'
import QuoteNew from '@/pages/QuoteNew'
import QuoteEdit from '@/pages/QuoteEdit'
import InvoicesList from '@/pages/InvoicesList'
import InvoiceDetail from '@/pages/InvoiceDetail'
import InvoiceNew from '@/pages/InvoiceNew'
import InvoiceEdit from '@/pages/InvoiceEdit'
import ExpensesList from '@/pages/ExpensesList'
import ExpenseNew from '@/pages/ExpenseNew'
import BankStatement from '@/pages/BankStatement'
import TripsList from '@/pages/TripsList'
import EnquiriesList from '@/pages/EnquiriesList'
import CalendarPage from '@/pages/Calendar'
import Reports from '@/pages/Reports'
import BreakEven from '@/pages/BreakEven'
import Settings from '@/pages/Settings'
import ProductsList from '@/pages/ProductsList'
import StockOrders from '@/pages/StockOrders'
import Leave from '@/pages/Leave'
import OnCallRoster from '@/pages/OnCallRoster'
import ImportData from '@/pages/ImportData'
import { FieldShell } from '@/components/field/FieldShell'
import FieldToday from '@/pages/field/FieldToday'
import FieldJobs from '@/pages/field/FieldJobs'
import FieldJobDetail from '@/pages/field/FieldJobDetail'
import FieldLeave from '@/pages/field/FieldLeave'
import FieldFindJob from '@/pages/field/FieldFindJob'

function OwnerApp() {
  return (
    <BusinessSettingsProvider>
      <NotificationsProvider>
      <ProductsProvider>
      <StockProvider>
      <CustomersProvider>
        <JobsProvider>
          <QuotesProvider>
            <InvoicesProvider>
              <ExpensesProvider>
              <TripsProvider>
              <PurchaseOrdersProvider>
              <BasPeriodsProvider>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route index element={<Dashboard />} />
                    <Route path="jobs" element={<JobsList />} />
                    <Route path="jobs/new" element={<JobNew />} />
                    <Route path="jobs/:id" element={<JobDetail />} />
                    <Route path="invoices" element={<InvoicesList />} />
                    <Route path="invoices/new" element={<InvoiceNew />} />
                    <Route path="invoices/:id" element={<InvoiceDetail />} />
                    <Route path="invoices/:id/edit" element={<InvoiceEdit />} />
                    <Route path="quotes" element={<QuotesList />} />
                    <Route path="quotes/new" element={<QuoteNew />} />
                    <Route path="quotes/:id" element={<QuoteDetail />} />
                    <Route path="quotes/:id/edit" element={<QuoteEdit />} />
                    <Route path="customers" element={<CustomersList />} />
                    <Route path="customers/new" element={<CustomerNew />} />
                    <Route path="customers/:id" element={<CustomerDetail />} />
                    <Route path="expenses" element={<ExpensesList />} />
                    <Route path="expenses/new" element={<ExpenseNew />} />
                    <Route path="expenses/bank" element={<BankStatement />} />
                    <Route path="trips" element={<TripsList />} />
                    <Route path="enquiries" element={<EnquiriesList />} />
                    <Route path="products" element={<ProductsList />} />
                    <Route path="orders" element={<StockOrders />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="break-even" element={<BreakEven />} />
                    <Route path="calendar" element={<CalendarPage />} />
                    <Route path="leave" element={<Leave />} />
                    <Route path="on-call" element={<OnCallRoster />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="import" element={<ImportData />} />
                  </Route>
                </Routes>
              </BasPeriodsProvider>
              </PurchaseOrdersProvider>
              </TripsProvider>
              </ExpensesProvider>
            </InvoicesProvider>
          </QuotesProvider>
        </JobsProvider>
      </CustomersProvider>
      </StockProvider>
      </ProductsProvider>
      </NotificationsProvider>
    </BusinessSettingsProvider>
  )
}

function EmployeeApp() {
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
          </Route>
        </Routes>
      </FieldJobsProvider>
    </BusinessSettingsProvider>
  )
}

function App() {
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
          <Route path="/i/:token" element={<InvoicePublic />} />
          <Route path="/q/:token" element={<QuotePublic />} />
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

export default App
