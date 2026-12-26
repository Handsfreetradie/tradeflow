import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** Catches a crash on one page so the menu stays usable, instead of the whole app going blank. Give it a `key` that changes per page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-lg font-semibold">{navigator.onLine ? 'Something went wrong on this page' : "You're offline"}</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {navigator.onLine
            ? 'Anything you already saved is safe. Reload to try again.'
            : "This page hasn't been opened on this device yet, so it needs a connection the first time."}
        </p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
        {navigator.onLine && <p className="max-w-sm break-words text-xs text-muted-foreground">{this.state.error.message}</p>}
      </div>
    )
  }
}
