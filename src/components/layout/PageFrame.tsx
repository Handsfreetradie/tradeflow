import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-secondary" />
      <div className="h-24 animate-pulse rounded-xl bg-secondary" />
      <div className="h-64 animate-pulse rounded-xl bg-secondary" />
    </div>
  )
}

/** The page area inside a shell: shows a placeholder while a page downloads, and contains crashes to that page. */
export function PageFrame() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageSkeleton />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  )
}
