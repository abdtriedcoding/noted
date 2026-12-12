'use client'

import { useMutation } from 'convex/react'
import { useEffect, useRef, useState } from 'react'

import { Check, Copy, Globe } from 'lucide-react'

import { api } from '@/convex/_generated/api'
import { type Id } from '@/convex/_generated/dataModel'

import { type Page } from './model'
import { useStore } from './store-convex'

export function PublishButton({ page, workspaceId }: { page: Page; workspaceId: Id<'workspaces'> }) {
  const { toast } = useStore()
  const updateDocument = useMutation(api.documents.updateDocument)
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copiedTimer, setCopiedTimer] = useState<number | undefined>(undefined)
  const btnRef = useRef<HTMLButtonElement>(null)
  const [origin, setOrigin] = useState('')
  const [pos, setPos] = useState({ x: 0, y: 0 })

  useEffect(() => setOrigin(window.location.origin), [])
  useEffect(() => () => window.clearTimeout(copiedTimer), [copiedTimer])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const published = !!page.isPublished
  const url = `${origin}/preview/${page.id}`

  const toggleOpen = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ x: Math.max(8, Math.min(r.right - 300, window.innerWidth - 308)), y: r.bottom + 6 })
    }
    setOpen((v) => !v)
  }

  const act = async (next: boolean) => {
    setSubmitting(true)
    try {
      await updateDocument({ id: page.id as Id<'documents'>, workspaceId, isPublished: next })
      toast(next ? 'Document published' : 'Note unpublished')
    } catch {
      toast(next ? 'Failed to publish document' : 'Failed to unpublish note')
    } finally {
      setSubmitting(false)
    }
  }

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast('Link copied successfully')
      window.clearTimeout(copiedTimer)
      setCopiedTimer(window.setTimeout(() => setCopied(false), 1000))
    } catch {
      toast("Couldn't copy the link")
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        Publish
        {published && <Globe size={14} style={{ color: '#0ea5e9' }} />}
      </button>
      {open && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 75 }}
            onClick={() => setOpen(false)}
            onContextMenu={(e) => {
              e.preventDefault()
              setOpen(false)
            }}
          />
          <div
            className="dropdown"
            style={{ position: 'fixed', left: pos.x, top: pos.y, width: 300, padding: 16, zIndex: 80 }}
            role="dialog"
            aria-label="Share document"
          >
            {published ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: '#0ea5e9' }}>
                  <Globe size={15} style={{ animation: 'wavePulse 1200ms ease-in-out infinite alternate' }} />
                  This note is live on web.
                </div>
                <div style={{ display: 'flex' }}>
                  <input
                    readOnly
                    value={url}
                    aria-label="Preview URL"
                    onFocus={(e) => e.currentTarget.select()}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: 32,
                      fontSize: 12,
                      padding: '0 10px',
                      borderRadius: '8px 0 0 8px',
                      border: '1px solid var(--line-2)',
                      borderRight: 'none',
                      background: 'var(--paper)',
                      color: 'var(--ink-2)',
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ height: 32, borderRadius: '0 8px 8px 0', padding: '0 12px' }}
                    onClick={copyUrl}
                    disabled={copied}
                    aria-label="Copy preview link"
                  >
                    {copied ? <Check size={14} style={{ color: 'var(--green)' }} /> : <Copy size={14} />}
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5 }}>
                  Anyone with this link can view a read-only copy. Only you can edit.
                </p>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  disabled={submitting}
                  onClick={() => void act(false)}
                >
                  {submitting ? 'Unpublishing…' : 'Unpublish'}
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <Globe size={30} style={{ color: 'var(--ink-3)', marginBottom: 8 }} />
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Publish this document</div>
                <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--ink-2)' }}>
                  Share your work with others.
                </p>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  disabled={submitting}
                  onClick={() => void act(true)}
                >
                  {submitting ? 'Publishing…' : 'Publish'}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  )
}
