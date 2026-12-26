import { Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { lazyPage } from '@/lib/lazyPage'
import { JobsProvider } from '@/lib/store/jobs-store'
import { CustomersProvider } from '@/lib/store/customers-store'
import { QuotesProvider } from '@/lib/store/quotes-store'
import { InvoicesProvider } from '@/lib/store/invoices-store'
import { ExpensesProvider } from '@/lib/store/expenses-store'
import { TripsProvider } from '@/lib/store/trips-store'
import { PurchaseOrdersProvider } from '@/lib/store/purchase-orders-store'
import { BasPeriodsProvider } from '@/lib/store/bas-periods-store'
import { BusinessSettingsProvider } from '@/lib/store/business-settings-store'
import { NotificationsProvider } from '@/lib/store/notifications-store'
import { ProductsProvider } from '@/lib/store/products-store'
import { StockProvider } from '@/lib/store/stock-store'
import NotFound from '@/pages/NotFound'

const Dashboard = lazyPage(() => import('@/pages/Dashboard'))
const JobsList = lazyPage(() => import('@/pages/JobsList'))
const JobDetail = lazyPage(() => import('@/pages/JobDetail'))
const JobNew = lazyPage(() => import('@/pages/JobNew'))
const CustomersList = lazyPage(() => import('@/pages/CustomersList'))
const CustomerDetail = lazyPage(() => import('@/pages/CustomerDetail'))
const CustomerNew = lazyPage(() => import('@/pages/CustomerNew'))
const QuotesList = lazyPage(() => import('@/pages/QuotesList'))
const QuoteDetail = lazyPage(() => import('@/pages/QuoteDetail'))
const QuoteNew = lazyPage(() => import('@/pages/QuoteNew'))
const QuoteEdit = lazyPage(() => import('@/pages/QuoteEdit'))
const InvoicesList = lazyPage(() => import('@/pages/InvoicesList'))
const InvoiceDetail = lazyPage(() => import('@/pages/InvoiceDetail'))
const InvoiceNew = lazyPage(() => import('@/pages/InvoiceNew'))
const InvoiceEdit = lazyPage(() => import('@/pages/InvoiceEdit'))
const ExpensesList = lazyPage(() => import('@/pages/ExpensesList'))
const ExpenseNew = lazyPage(() => import('@/pages/ExpenseNew'))
const BankStatement = lazyPage(() => import('@/pages/BankStatement'))
const TripsList = lazyPage(() => import('@/pages/TripsList'))
const EnquiriesList = lazyPage(() => import('@/pages/EnquiriesList'))
const CalendarPage = lazyPage(() => import('@/pages/Calendar'))
const Reports = lazyPage(() => import('@/pages/Reports'))
const BreakEven = lazyPage(() => import('@/pages/BreakEven'))
const Settings = lazyPage(() => import('@/pages/Settings'))
const ProductsList = lazyPage(() => import('@/pages/ProductsList'))
const StockOrders = lazyPage(() => import('@/pages/StockOrders'))
const Leave = lazyPage(() => import('@/pages/Leave'))
const OnCallRoster = lazyPage(() => import('@/pages/OnCallRoster'))
const ImportData = lazyPage(() => import('@/pages/ImportData'))

export default function OwnerApp() {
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
                    <Route path="expenses/:id/edit" element={<ExpenseNew />} />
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
                    <Route path="*" element={<NotFound />} />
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
