'use client'

import { useQuery } from 'convex/react'
import { notFound, useParams } from 'next/navigation'

import CoverImage from '@/components/document/cover-image'
import Editor from '@/components/document/editor'
import Toolbar from '@/components/document/toolbar'
import { PreviewBlocks } from '@/components/quire/PreviewBlocks'
import Spinner from '@/components/spinner'

import { api } from '@/convex/_generated/api'
import { type Id } from '@/convex/_generated/dataModel'

export default function PreviewPage() {
  const params = useParams()
  const rawId = params?.documentId as string | undefined
  // Malformed IDs fail Convex's v.id() validator server-side (throws) —
  // guard format first so bad links land on the not-found page instead.
  const looksLikeConvexId = !!rawId && /^[a-zA-Z0-9_-]{16,}$/.test(rawId)
  const documentId = rawId as Id<'documents'>

  const document = useQuery(
    api.documents.getPreviewDocumentById,
    looksLikeConvexId ? { documentId } : 'skip',
  )

  if (!looksLikeConvexId) {
    notFound()
  }

  if (document === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size={'lg'} />
      </div>
    )
  }

  if (document === null) {
    notFound()
  }

  // Quire-native documents render with the Quire read-only renderer;
  // legacy Novel documents keep the original preview path.
  if (document.blocksData) {
    return <PreviewBlocks doc={document} />
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#36393f]">
      {document.coverImage && (
        <CoverImage id={document._id} imgUrl={document.coverImage} preview />
      )}
      <div className="p-4">
        <Toolbar document={document} preview />
        <Editor
          id={document._id}
          initialContent={document.content}
          editable={false}
        />
      </div>
    </div>
  )
}
