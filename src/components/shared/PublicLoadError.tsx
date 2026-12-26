import { Button } from '@/components/ui/button'
import { LogoMark } from '@/components/shared/Logo'

/** For customers on a patchy connection — "not found" would make them think the link is wrong. */
export function PublicLoadError({ what }: { what: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-background p-6 text-center">
      <LogoMark className="size-10" />
      <h1 className="mt-2 text-lg font-semibold">Couldn't load your {what}</h1>
      <p className="text-sm text-muted-foreground">Check your internet connection and try again.</p>
      <Button className="mt-2" onClick={() => window.location.reload()}>
        Try again
      </Button>
    </div>
  )
}
