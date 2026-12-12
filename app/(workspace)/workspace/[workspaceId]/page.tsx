'use client'

import { useParams } from 'next/navigation'

import { QuireWorkspace } from '@/components/quire/QuireShell'

import { type Id } from '@/convex/_generated/dataModel'

export default function WorkspaceIdPage() {
  const params = useParams()
  const workspaceId = params?.workspaceId as Id<'workspaces'>

  return <QuireWorkspace workspaceId={workspaceId} />
}
