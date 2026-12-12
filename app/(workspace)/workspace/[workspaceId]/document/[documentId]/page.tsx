import { redirect } from 'next/navigation'

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ workspaceId: string; documentId: string }>
}) {
  const { workspaceId, documentId } = await params
  // Legacy per-document URLs now open inside the Quire shell.
  redirect(`/workspace/${workspaceId}#/page/${documentId}`)
}
