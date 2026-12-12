export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // The Quire shell (rendered by the workspace page) owns the chrome now.
  return <>{children}</>
}
