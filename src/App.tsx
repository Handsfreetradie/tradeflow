import { Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { LogoMark } from '@/components/shared/Logo'
import { lazyPage } from '@/lib/lazyPage'

// Customers opening an invoice or quote link only download that one page, not the whole app.
const InvoicePublic = lazyPage(() => import('@/pages/InvoicePublic'))
const QuotePublic = lazyPage(() => import('@/pages/QuotePublic'))
const SignedInApp = lazyPage(() => import('@/SignedInApp'))

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background" aria-busy="true" aria-label="Loading">
      <LogoMark className="size-12 animate-pulse" />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/i/:token" element={<InvoicePublic />} />
          <Route path="/q/:token" element={<QuotePublic />} />
          <Route path="/*" element={<SignedInApp />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}
