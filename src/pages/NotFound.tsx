import { SearchX } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { EmptyState } from '@/components/ui/empty-state'

export default function NotFound({ home = '/' }: { home?: string }) {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon={SearchX}
      title="Page not found"
      description="That link doesn't go anywhere. It may have moved or been deleted."
      actionLabel="Go home"
      onAction={() => navigate(home, { replace: true })}
      className="min-h-[60vh]"
    />
  )
}
