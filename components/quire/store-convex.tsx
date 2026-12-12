'use client'

import { useMutation, useQuery } from 'convex/react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { api } from '@/convex/_generated/api'
import { type Doc, type Id } from '@/convex/_generated/dataModel'

import {
  b,
  templatePage,
  uid,
  type AppState,
  type Block,
  type Column,
  type DbRow,
  type Page,
  type TemplateKey,
  type Workspace,
} from './model'

type DocRow = Doc<'documents'>

/* ---------- legacy Novel/Tiptap JSON -> Quire blocks ---------- */

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const HIGHLIGHT_HEX: Record<string, string> = {
  purple: '#e9d5ff',
  red: '#fecaca',
  yellow: '#fef08a',
  blue: '#bfdbfe',
  green: '#bbf7d0',
  orange: '#fed7aa',
  pink: '#fbcfe8',
  gray: '#e7e5e4',
}

function inlineHtml(nodes: unknown[]): string {
  let out = ''
  for (const n of nodes ?? []) {
    const node = n as {
      type?: string
      text?: string
      marks?: { type: string; attrs?: { href?: string; color?: string } }[]
      content?: unknown[]
    }
    if (node.type === 'text' && node.text != null) {
      let t = escHtml(node.text)
      for (const m of node.marks ?? []) {
        if (m.type === 'bold') t = `<b>${t}</b>`
        else if (m.type === 'italic') t = `<i>${t}</i>`
        else if (m.type === 'underline') t = `<u>${t}</u>`
        else if (m.type === 'strike') t = `<s>${t}</s>`
        else if (m.type === 'code') t = `<code>${t}</code>`
        else if (m.type === 'link' && m.attrs?.href)
          t = `<a href="${escHtml(m.attrs.href).replace(/"/g, '&quot;')}">${t}</a>`
        else if (m.type === 'textStyle' && m.attrs?.color && /^#[0-9a-fA-F]{3,8}$/.test(m.attrs.color))
          t = `<span style="color:${m.attrs.color}">${t}</span>`
        else if (m.type === 'highlight' && m.attrs?.color) {
          const name = m.attrs.color.replace('var(--novel-highlight-', '').replace(')', '')
          const hex = HIGHLIGHT_HEX[name] ?? (/^#[0-9a-fA-F]{3,8}$/.test(m.attrs.color) ? m.attrs.color : null)
          if (hex) t = `<mark style="background:${hex}">${t}</mark>`
        }
      }
      out += t
    } else if (node.type === 'hardBreak') {
      out += '<br>'
    } else if (node.content) {
      out += inlineHtml(node.content)
    }
  }
  return out
}

function textOf(nodes: unknown[]): string {
  let out = ''
  for (const n of nodes ?? []) {
    const node = n as { type?: string; text?: string; content?: unknown[] }
    if (node.type === 'text') out += node.text ?? ''
    else if (node.type === 'hardBreak') out += '\n'
    else if (node.content) out += textOf(node.content)
  }
  return out
}

export function tiptapToBlocks(json: string): Block[] {
  try {
    const doc = JSON.parse(json) as { content?: unknown[] }
    const blocks: Block[] = []
    const walkList = (node: { content?: unknown[] }, kind: 'bullet' | 'numbered' | 'todo') => {
      for (const item of (node.content ?? []) as {
        type?: string
        attrs?: { checked?: boolean }
        content?: { type?: string; content?: unknown[] }[]
      }[]) {
        // Join ALL direct paragraphs (later ones were previously dropped),
        // then recurse into nested lists so their items are not lost.
        const html = (item.content ?? [])
          .filter((c) => c.type === 'paragraph')
          .map((c) => inlineHtml(c.content ?? []))
          .filter(Boolean)
          .join('<br>')
        blocks.push(kind === 'todo' ? b('todo', html, !!item.attrs?.checked) : b(kind, html))
        for (const child of item.content ?? []) {
          if (child.type === 'bulletList') walkList(child, 'bullet')
          else if (child.type === 'orderedList') walkList(child, 'numbered')
          else if (child.type === 'taskList') walkList(child, 'todo')
        }
      }
    }
    for (const raw of doc.content ?? []) {
      const node = raw as { type: string; attrs?: { level?: number }; content?: unknown[] }
      switch (node.type) {
        case 'heading': {
          const lvl = Math.min(3, Math.max(1, node.attrs?.level ?? 1))
          blocks.push(b(`h${lvl}` as Block['type'], inlineHtml(node.content ?? [])))
          break
        }
        case 'paragraph': {
          const html = inlineHtml(node.content ?? [])
          if (html.trim()) blocks.push(b('text', html))
          break
        }
        case 'bulletList':
          walkList(node, 'bullet')
          break
        case 'orderedList':
          walkList(node, 'numbered')
          break
        case 'taskList':
          walkList(node, 'todo')
          break
        case 'blockquote': {
          const html = (node.content ?? [])
            .map((c) => inlineHtml((c as { content?: unknown[] }).content ?? []))
            .filter(Boolean)
            .join('<br>')
          blocks.push(b('quote', html))
          break
        }
        case 'codeBlock':
          blocks.push(b('code', escHtml(textOf(node.content ?? []))))
          break
        case 'horizontalRule':
          blocks.push(b('divider', ''))
          break
        case 'image': {
          const attrs = (node as { attrs?: { src?: string; alt?: string } }).attrs
          if (attrs?.src) blocks.push({ ...b('image', ''), src: attrs.src, alt: attrs.alt ?? '' })
          break
        }
        case 'youtube': {
          const attrs = (node as { attrs?: { src?: string } }).attrs
          if (attrs?.src) blocks.push({ ...b('youtube', ''), src: attrs.src })
          break
        }
        case 'twitter': {
          const attrs = (node as { attrs?: { src?: string } }).attrs
          const href = attrs?.src
            ? /^https?:\/\//.test(attrs.src)
              ? attrs.src
              : `https://x.com/i/status/${attrs.src}`
            : null
          if (href) blocks.push(b('text', `<a href="${escHtml(href)}">Post on X</a>`))
          break
        }
        default:
          if (node.content) {
            const html = inlineHtml(node.content)
            if (html.trim()) blocks.push(b('text', html))
          }
      }
    }
    return blocks.length ? blocks : [b('text', '')]
  } catch {
    return [b('text', '')]
  }
}

/* ---------- doc -> Quire Page mapping ---------- */

interface DbData {
  columns: Column[]
  rows: DbRow[]
  dbView?: 'table' | 'board'
}

function docToPage(doc: DocRow): Page {
  const kind = doc.kind === 'database' ? 'database' : 'doc'
  let blocks: Block[] = [b('text', '')]
  let columns: Column[] | undefined
  let rows: DbRow[] | undefined
  let dbView: 'table' | 'board' | undefined

  if (doc.blocksData) {
    try {
      const parsed = JSON.parse(doc.blocksData)
      if (kind === 'database') {
        columns = (parsed.columns ?? []) as Column[]
        rows = (parsed.rows ?? []) as DbRow[]
        dbView = parsed.dbView
      } else if (Array.isArray(parsed)) {
        blocks = parsed as Block[]
      }
    } catch {
      /* fall through to legacy/default */
    }
  }
  if (kind === 'doc' && !doc.blocksData && doc.content) {
    blocks = tiptapToBlocks(doc.content)
  }

  return {
    id: doc._id,
    title: doc.title,
    icon: doc.icon ?? '',
    // '' sentinel (legacy/cleared fields) must behave as absent: coverImage
    // '' would shadow a gradient cover under ??, and parentId '' never
    // matches childrenOf(pages, null), orphaning the page from the tree.
    cover: doc.coverImage ? doc.coverImage : doc.cover ? doc.cover : null,
    parentId: doc.parentId ? doc.parentId : null,
    favorite: !!doc.favorite,
    trashed: doc.isArchived,
    kind,
    isPublished: doc.isPublished,
    blocks,
    columns,
    rows,
    dbView,
    tags: doc.tags ?? [],
    createdAt: doc._creationTime,
    updatedAt: doc.updatedAt ?? doc._creationTime,
  }
}

function pageToCreateArgs(page: Omit<Page, 'id' | 'createdAt' | 'updatedAt'>) {
  const isDb = page.kind === 'database'
  return {
    title: page.title,
    icon: page.icon || undefined,
    cover: page.cover && !page.cover.startsWith('http') ? page.cover : undefined,
    coverImage: page.cover?.startsWith('http') ? page.cover : undefined,
    parentId: page.parentId ?? undefined,
    favorite: page.favorite || undefined,
    tags: page.tags.length ? page.tags : undefined,
    kind: page.kind,
    blocksData: JSON.stringify(
      isDb ? { columns: page.columns ?? [], rows: page.rows ?? [], dbView: page.dbView ?? 'table' } : page.blocks,
    ),
  }
}

/* ----- pending-patch merge helpers -----
   Callers build whole-array snapshots (rows/columns/blocks) from the last
   server-rendered props, which lag the debounce queue. Two edits inside the
   600ms window would otherwise lose the first: the second snapshot is based
   on pre-first-edit props. Fix: keep the queued snapshot as the base and
   apply only the diff (server-base -> new snapshot) onto it. */
function parsePendingDb(raw: unknown): DbData | undefined {
  if (typeof raw !== 'string') return undefined
  try {
    const p = JSON.parse(raw) as DbData
    if (p && !Array.isArray(p) && ('columns' in p || 'rows' in p)) {
      return { columns: p.columns ?? [], rows: p.rows ?? [], dbView: p.dbView }
    }
  } catch {
    /* not a db payload */
  }
  return undefined
}

function parsePendingBlocks(raw: unknown): Block[] | undefined {
  if (typeof raw !== 'string') return undefined
  try {
    const p = JSON.parse(raw) as unknown
    if (Array.isArray(p)) return p as Block[]
  } catch {
    /* not a blocks payload */
  }
  return undefined
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function mergeRows(base: DbRow[], pending: DbRow[], patch: DbRow[]): DbRow[] {
  const baseById = new Map(base.map((r) => [r.id, r]))
  const res = pending.map((r) => ({ ...r, cells: { ...r.cells } }))
  const resById = new Map(res.map((r) => [r.id, r]))
  const patchIds = new Set(patch.map((r) => r.id))
  for (const pr of patch) {
    const br = baseById.get(pr.id)
    if (!br) {
      if (!resById.has(pr.id)) res.push({ ...pr, cells: { ...pr.cells } })
      continue
    }
    const target = resById.get(pr.id)
    if (!target) continue // deleted in pending; stale patch must not resurrect
    for (const k of new Set([...Object.keys(br.cells), ...Object.keys(pr.cells)])) {
      if (pr.cells[k] !== br.cells[k]) {
        if (k in pr.cells) target.cells[k] = pr.cells[k]!
        else delete target.cells[k]
      }
    }
  }
  // Rows present in base but dropped by the patch were deleted on purpose.
  const kept = res.filter((r) => !baseById.has(r.id) || patchIds.has(r.id))
  const keptById = new Map(kept.map((r) => [r.id, r]))
  const ordered = patch.flatMap((r) => {
    const hit = keptById.get(r.id)
    return hit ? [hit] : []
  })
  for (const r of kept) if (!patchIds.has(r.id)) ordered.push(r)
  return ordered
}

function mergeColumns(base: Column[], pending: Column[], patch: Column[]): Column[] {
  const baseById = new Map(base.map((c) => [c.id, c]))
  const res = [...pending]
  const resById = new Map(res.map((c) => [c.id, c]))
  const patchIds = new Set(patch.map((c) => c.id))
  for (const pc of patch) {
    const bc = baseById.get(pc.id)
    if (!bc) {
      if (!resById.has(pc.id)) res.push(pc)
    } else if (!sameJson(pc, bc)) {
      const i = res.findIndex((c) => c.id === pc.id)
      if (i >= 0) res[i] = pc
    }
  }
  const kept = res.filter((c) => !baseById.has(c.id) || patchIds.has(c.id))
  const keptById = new Map(kept.map((c) => [c.id, c]))
  const ordered = patch.flatMap((c) => {
    const hit = keptById.get(c.id)
    return hit ? [hit] : []
  })
  for (const c of kept) if (!patchIds.has(c.id)) ordered.push(c)
  return ordered
}

function mergeBlocks(base: Block[], pending: Block[], patch: Block[]): Block[] {
  const baseById = new Map(base.map((x) => [x.id, x]))
  const res = [...pending]
  const patchIds = new Set(patch.map((x) => x.id))
  for (const pb of patch) {
    const bb = baseById.get(pb.id)
    if (!bb) {
      if (!res.some((x) => x.id === pb.id)) res.push(pb)
    } else if (!sameJson(pb, bb)) {
      const i = res.findIndex((x) => x.id === pb.id)
      if (i >= 0) res[i] = pb
    }
  }
  const kept = res.filter((x) => !baseById.has(x.id) || patchIds.has(x.id))
  const keptById = new Map(kept.map((x) => [x.id, x]))
  const ordered = patch.flatMap((x) => {
    const hit = keptById.get(x.id)
    return hit ? [hit] : []
  })
  for (const x of kept) if (!patchIds.has(x.id)) ordered.push(x)
  return ordered
}

/* ---------- store ---------- */

interface Store {
  state: AppState
  setState: (fn: (s: AppState) => AppState) => void
  savedAt: number | null
  loading: boolean
  workspaceId: Id<'workspaces'>
  toast: (msg: string) => void
  toasts: { id: string; msg: string }[]
  openPage: (id: string) => void
  goHome: () => void
  goTrash: () => void
  addPage: (key?: TemplateKey, opts?: { parentId?: string | null; title?: string; open?: boolean }) => Page
  updatePage: (id: string, patch: Partial<Page>) => void
  updateBlocks: (id: string, blocks: Block[]) => void
  trashPage: (id: string) => void
  restorePage: (id: string) => void
  deleteForever: (id: string) => void
  duplicatePage: (id: string) => void
  setWorkspace: (patch: Partial<Workspace>) => void
  openByTitle: (title: string) => void
  importPages: (pages: Page[]) => Promise<void>
  resetWorkspace: () => Promise<void>
}

const Ctx = createContext<Store | null>(null)

const pushHash = (h: string) => {
  if (typeof window !== 'undefined' && location.hash !== h) history.pushState(null, '', h)
}

export function StoreProvider({
  children,
  workspaceId,
}: {
  children: ReactNode
  workspaceId: Id<'workspaces'>
}) {
  const liveDocs = useQuery(api.documents.getDocuments, { workspaceId })
  const trashDocs = useQuery(api.documents.getTrashDocuments, { workspaceId })
  const workspaceDoc = useQuery(api.documents.getWorkspaceById, { workspaceId })
  const me = useQuery(api.user.currentUser)

  const createDocument = useMutation(api.documents.createDocument)
  const updateDocument = useMutation(api.documents.updateDocument)
  const archiveDocument = useMutation(api.documents.archiveDocument)
  const restoreDocument = useMutation(api.documents.restoreDocument)
  const removeDocument = useMutation(api.documents.removeDocument)
  const renameWorkspaceMut = useMutation(api.documents.renameWorkspace)

  const [activePageId, setActivePageId] = useState<string | null>(null)
  const [surface, setSurface] = useState<AppState['surface']>('home')
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    if (typeof window === 'undefined') return 'system'
    const stored = localStorage.getItem('quire-theme')
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
  })
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  )
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const [toasts, setToasts] = useState<{ id: string; msg: string }[]>([])

  const loading = liveDocs === undefined || trashDocs === undefined

  const pages: Page[] = useMemo(() => {
    if (loading) return []
    return [...(liveDocs ?? []).map(docToPage), ...(trashDocs ?? []).map(docToPage)]
  }, [liveDocs, trashDocs, loading])

  const pagesRef = useRef(pages)
  pagesRef.current = pages

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const resolve = () => setResolvedTheme(theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme)
    resolve()
    mq.addEventListener('change', resolve)
    return () => mq.removeEventListener('change', resolve)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    try {
      localStorage.setItem('quire-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme, resolvedTheme])

  const toast = useCallback((msg: string) => {
    const id = uid()
    setToasts((t) => [...t.slice(-2), { id, msg }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])

  /* ---- debounced field writes ---- */
  const pending = useRef(new Map<string, Record<string, unknown>>())
  const timers = useRef(new Map<string, number>())

  const flush = useCallback(
    (id: string) => {
      const patch = pending.current.get(id)
      if (!patch) return
      pending.current.delete(id)
      window.clearTimeout(timers.current.get(id))
      timers.current.delete(id)
      updateDocument({ id: id as Id<'documents'>, workspaceId, ...patch })
        .then(() => setSavedAt(Date.now()))
        .catch(() => toast("Couldn't save your changes — check your connection and try again"))
    },
    [updateDocument, workspaceId, toast],
  )

  const cancelPending = useCallback((id: string) => {
    pending.current.delete(id)
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
  }, [])

  const queuePatch = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      const cur = pending.current.get(id) ?? {}
      pending.current.set(id, { ...cur, ...patch })
      window.clearTimeout(timers.current.get(id))
      timers.current.set(id, window.setTimeout(() => flush(id), 600))
    },
    [flush],
  )

  useEffect(() => {
    const flushAll = () => {
      for (const id of [...pending.current.keys()]) flush(id)
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushAll()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', flushAll)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', flushAll)
      // Provider unmount (navigation away / logout): don't strand the
      // <600ms debounce window. Page-switching inside the provider keeps
      // timers alive, so this only fires on real teardown.
      flushAll()
    }
  }, [flush])

  const subtreeIds = useCallback((rootId: string): string[] => {
    const all = pagesRef.current
    const ids = new Set<string>([rootId])
    let grew = true
    while (grew) {
      grew = false
      for (const p of all) {
        if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) {
          ids.add(p.id)
          grew = true
        }
      }
    }
    return [...ids]
  }, [])

  const openPage = useCallback((id: string) => {
    setActivePageId(id)
    setSurface('page')
    pushHash(`#/page/${id}`)
  }, [])

  const goHome = useCallback(() => {
    setSurface('home')
    pushHash('#/home')
  }, [])

  const goTrash = useCallback(() => {
    setSurface('trash')
    pushHash('#/trash')
  }, [])

  const addPage: Store['addPage'] = useCallback(
    (key = 'blank', opts) => {
      const tpl = templatePage(key, opts?.title)
      const optimistic: Page = {
        id: 'pending',
        ...tpl,
        parentId: opts?.parentId ?? null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      createDocument({
        workspaceId,
        ...pageToCreateArgs({ ...tpl, parentId: opts?.parentId ?? null }),
      })
        .then((newId) => {
          setSavedAt(Date.now())
          if (opts?.open !== false) {
            setActivePageId(newId)
            setSurface('page')
            pushHash(`#/page/${newId}`)
          }
        })
        .catch((e) => toast(`Couldn't create page: ${e instanceof Error ? e.message : 'error'}`))
      return optimistic
    },
    [createDocument, workspaceId, toast],
  )

  const updatePage = useCallback(
    (id: string, patch: Partial<Page>) => {
      const args: Record<string, unknown> = {}
      if (patch.title !== undefined) args.title = patch.title
      if (patch.icon !== undefined) args.icon = patch.icon
      if (patch.favorite !== undefined) args.favorite = patch.favorite
      if (patch.tags !== undefined) args.tags = patch.tags
      if (patch.parentId !== undefined) args.parentId = patch.parentId ?? ''
      if (patch.cover !== undefined) {
        // Always write BOTH cover fields: gradient (cover) and uploaded
        // image (coverImage) share one UI slot, and docToPage prefers
        // coverImage. Writing only one would let a stale queued value for
        // the other resurrect the old cover. '' = cleared (server stores
        // the field absent).
        if (patch.cover === null) {
          args.cover = ''
          args.coverImage = ''
        } else if (patch.cover.startsWith('http')) {
          args.cover = ''
          args.coverImage = patch.cover
        } else {
          args.cover = patch.cover
          args.coverImage = ''
        }
      }
      if (patch.kind !== undefined || patch.columns !== undefined || patch.rows !== undefined || patch.dbView !== undefined) {
        const cur = pagesRef.current.find((p) => p.id === id)
        // Missing fields must come from the queued snapshot first, not the
        // lagging server props — otherwise e.g. deleteColumn (columns patch
        // then rows patch) resurrects the column from pagesRef.
        const pendDb = parsePendingDb(pending.current.get(id)?.blocksData)
        const baseColumns = cur?.columns ?? []
        const baseRows = cur?.rows ?? []
        let columns = patch.columns ?? pendDb?.columns ?? baseColumns
        let rows = patch.rows ?? pendDb?.rows ?? baseRows
        const dbView = patch.dbView ?? pendDb?.dbView ?? cur?.dbView ?? 'table'
        if (pendDb && patch.columns) columns = mergeColumns(baseColumns, pendDb.columns, patch.columns)
        if (pendDb && patch.rows) rows = mergeRows(baseRows, pendDb.rows, patch.rows)
        args.kind = patch.kind ?? cur?.kind ?? 'database'
        args.blocksData = JSON.stringify({ columns, rows, dbView })
      }
      if (patch.blocks !== undefined) {
        const cur = pagesRef.current.find((p) => p.id === id)
        const pendBlocks = parsePendingBlocks(pending.current.get(id)?.blocksData)
        args.blocksData = JSON.stringify(
          pendBlocks && cur ? mergeBlocks(cur.blocks, pendBlocks, patch.blocks) : patch.blocks,
        )
      }
      if (Object.keys(args).length) queuePatch(id, args)
      // No optimistic setSavedAt here: flush() stamps it only after the
      // mutation actually lands, so the indicator never claims a save
      // that is still queued (or failed).
    },
    [queuePatch],
  )

  const updateBlocks = useCallback(
    (id: string, blocks: Block[]) => {
      queuePatch(id, { blocksData: JSON.stringify(blocks) })
    },
    [queuePatch],
  )

  const trashPage = useCallback(
    (id: string) => {
      const ids = subtreeIds(id)
      // Land queued edits first so they aren't stranded in trash.
      for (const pid of ids) flush(pid)
      void Promise.allSettled(
        ids.map((pid) => archiveDocument({ id: pid as Id<'documents'>, workspaceId })),
      ).then((results) => {
        if (results.some((r) => r.status === 'rejected')) {
          toast("Couldn't move everything to trash — some pages may still be visible")
        } else {
          setSavedAt(Date.now())
        }
      })
      const remaining = pagesRef.current.filter((p) => !p.trashed && !ids.includes(p.id))
      const stillThere = remaining.some((p) => p.id === activePageId)
      if (!stillThere) {
        const fallback = remaining[0]
        setActivePageId(fallback?.id ?? null)
        setSurface(fallback ? 'page' : 'home')
        if (fallback) pushHash(`#/page/${fallback.id}`)
        else pushHash('#/home')
      }
    },
    [archiveDocument, workspaceId, subtreeIds, activePageId, flush, toast],
  )

  const restorePage = useCallback(
    (id: string) => {
      const ids = subtreeIds(id)
      for (const pid of ids) flush(pid)
      void Promise.allSettled(
        ids.map((pid) => restoreDocument({ id: pid as Id<'documents'>, workspaceId })),
      ).then((results) => {
        if (results.some((r) => r.status === 'rejected')) {
          toast("Couldn't restore everything — check Trash")
        } else {
          setSavedAt(Date.now())
        }
      })
    },
    [restoreDocument, workspaceId, subtreeIds, flush, toast],
  )

  const deleteForever = useCallback(
    (id: string) => {
      const ids = subtreeIds(id)
      // Cancel queued edits: a debounced patch landing after the delete
      // would fail (and its toast would be meaningless noise).
      for (const pid of ids) cancelPending(pid)
      void Promise.allSettled(
        ids.map((pid) => removeDocument({ id: pid as Id<'documents'>, workspaceId })),
      ).then((results) => {
        if (results.some((r) => r.status === 'rejected')) {
          toast("Couldn't delete everything forever — some pages remain in Trash")
        } else {
          setSavedAt(Date.now())
        }
      })
    },
    [removeDocument, workspaceId, subtreeIds, cancelPending, toast],
  )

  const duplicatePage = useCallback(
    (id: string) => {
      flush(id) // land queued edits so the copy includes the latest state
      const src = pagesRef.current.find((p) => p.id === id)
      if (!src) return
      let blocksData: string
      if (src.kind === 'database' && src.columns && src.rows) {
        const newCols = src.columns.map((c) => ({ ...c, id: uid() }))
        const idMap = new Map(src.columns.map((c, i) => [c.id, newCols[i]!.id]))
        const newRows = src.rows.map((r) => ({
          id: uid(),
          cells: Object.fromEntries(Object.entries(r.cells).map(([k, v]) => [idMap.get(k) ?? k, v])),
        }))
        blocksData = JSON.stringify({ columns: newCols, rows: newRows, dbView: src.dbView ?? 'table' })
      } else {
        blocksData = JSON.stringify(src.blocks.map((x) => ({ ...x, id: uid() })))
      }
      createDocument({
        workspaceId,
        title: `${src.title || 'Untitled'} (copy)`,
        icon: src.icon || undefined,
        cover: src.cover && !src.cover.startsWith('http') ? src.cover : undefined,
        coverImage: src.cover?.startsWith('http') ? src.cover : undefined,
        parentId: src.parentId ?? undefined,
        favorite: src.favorite || undefined,
        tags: src.tags.length ? src.tags : undefined,
        kind: src.kind,
        blocksData,
      })
        .then((newId) => {
          setActivePageId(newId)
          setSurface('page')
          pushHash(`#/page/${newId}`)
          toast('Page duplicated')
        })
        .catch(() => toast("Couldn't duplicate page"))
    },
    [createDocument, workspaceId, toast, flush],
  )

  const setWorkspace = useCallback(
    (patch: Partial<Workspace>) => {
      if (patch.theme) setTheme(patch.theme)
      if (patch.name) {
        renameWorkspaceMut({ workspaceId, name: patch.name }).catch(() =>
          toast("Couldn't rename workspace"),
        )
      }
    },
    [renameWorkspaceMut, workspaceId, toast],
  )

  const openByTitle = useCallback(
    (title: string) => {
      const found = pagesRef.current.find(
        (p) => !p.trashed && p.title.toLowerCase() === title.toLowerCase(),
      )
      if (found) {
        openPage(found.id)
        return
      }
      addPage('blank', { title })
    },
    [addPage, openPage],
  )

  const importPages = useCallback(
    async (imported: Page[]) => {
      try {
        // Two passes: create every page as a root first, then re-point
        // parentId at the IMPORTED copy of the parent. Copying the old
        // parentId verbatim would attach children to the original pages
        // (same-workspace import) or orphan them invisibly (import into a
        // new workspace, where the old ids don't exist).
        const idMap = new Map<string, string>()
        const created: { src: Page; newId: string }[] = []
        for (const p of imported) {
          const args = pageToCreateArgs({ ...p, parentId: null })
          const newId = await createDocument({ workspaceId, ...args })
          idMap.set(p.id, newId)
          created.push({ src: p, newId })
        }
        for (const { src, newId } of created) {
          const newParentId = src.parentId ? idMap.get(src.parentId) : undefined
          if (newParentId) {
            await updateDocument({
              id: newId as Id<'documents'>,
              workspaceId,
              parentId: newParentId,
            }).catch(() => undefined)
          }
          if (src.trashed) {
            await archiveDocument({ id: newId as Id<'documents'>, workspaceId }).catch(
              () => undefined,
            )
          }
        }
        toast('Workspace imported')
      } catch {
        toast("That file doesn't look like a Quire backup")
      }
    },
    [createDocument, archiveDocument, updateDocument, workspaceId, toast],
  )

  const resetWorkspace = useCallback(async () => {
    const live = pagesRef.current.filter((p) => !p.trashed)
    const results = await Promise.allSettled(
      live.map((p) => archiveDocument({ id: p.id as Id<'documents'>, workspaceId })),
    )
    setActivePageId(null)
    setSurface('home')
    pushHash('#/home')
    if (results.some((r) => r.status === 'rejected')) {
      toast("Couldn't archive every page — some pages are still visible")
    } else {
      toast('Every page archived — restore anytime from Trash')
    }
  }, [archiveDocument, workspaceId, toast])

  const setState = useCallback((fn: (s: AppState) => AppState) => {
    /* Compatibility shim: only surface/activePageId are client-owned. Other
       mutations go through the dedicated actions above. */
    const cur: AppState = {
      workspace: {
        name: workspaceDoc?.name ?? 'My workspace',
        userName: me?.name ?? '',
        theme,
        resolvedTheme,
        onboarded: true,
        image: workspaceDoc?.image ?? undefined,
        userEmail: me?.email,
        userImage: me?.image,
      },
      pages: pagesRef.current,
      activePageId,
      surface,
      searchQuery: '',
    }
    const next = fn(cur)
    if (next.surface !== surface) setSurface(next.surface)
    if (next.activePageId !== activePageId) setActivePageId(next.activePageId)
  }, [workspaceDoc, me, theme, resolvedTheme, activePageId, surface])

  const state: AppState = useMemo(
    () => ({
      workspace: {
        name: workspaceDoc?.name ?? 'My workspace',
        userName: me?.name ?? '',
        theme,
        resolvedTheme,
        onboarded: true,
        image: workspaceDoc?.image ?? undefined,
        userEmail: me?.email,
        userImage: me?.image,
      },
      pages,
      activePageId,
      surface,
      searchQuery: '',
    }),
    [workspaceDoc, me, theme, resolvedTheme, pages, activePageId, surface],
  )

  const value = useMemo<Store>(
    () => ({
      state,
      setState,
      savedAt,
      loading,
      workspaceId,
      toast,
      toasts,
      openPage,
      goHome,
      goTrash,
      addPage,
      updatePage,
      updateBlocks,
      trashPage,
      restorePage,
      deleteForever,
      duplicatePage,
      setWorkspace,
      openByTitle,
      importPages,
      resetWorkspace,
    }),
    [
      state, setState, savedAt, loading, workspaceId, toast, toasts, openPage, goHome, goTrash,
      addPage, updatePage, updateBlocks, trashPage, restorePage, deleteForever, duplicatePage,
      setWorkspace, openByTitle, importPages, resetWorkspace,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useStore outside provider')
  return ctx
}
