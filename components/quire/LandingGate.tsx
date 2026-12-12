'use client'

import { useConvexAuth, useQuery } from 'convex/react'
import { useRouter } from 'next/navigation'
import { useCallback } from 'react'

import { api } from '@/convex/_generated/api'

import { Landing } from './Landing'

export function LandingGate() {
  const router = useRouter()
  const { isAuthenticated, isLoading } = useConvexAuth()
  const workspaces = useQuery(
    api.documents.getWorkspaces,
    isAuthenticated ? {} : 'skip',
  )

  const enter = useCallback(() => {
    if (isLoading) return
    if (!isAuthenticated) {
      router.push('/auth')
      return
    }
    // Workspaces query still in flight: `undefined` must not be read as
    // "no workspace yet" or returning users get sent to the create page.
    if (workspaces === undefined) return
    const first = workspaces[0]
    router.push(first ? `/workspace/${first._id}` : '/workspace')
  }, [isAuthenticated, isLoading, router, workspaces])

  return <Landing onStart={enter} onOpenApp={enter} />
}
