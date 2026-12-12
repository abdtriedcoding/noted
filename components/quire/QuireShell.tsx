'use client'

import { useTheme } from 'next-themes'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  Check,
  ChevronRight,
  Copy,
  Download,
  Home,
  Keyboard,
  Laptop,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Search,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

import { type Id } from '@/convex/_generated/dataModel'

import { download, pageToMarkdown, type Page } from './model'
import { StoreProvider, useStore } from './store-convex'
import { Sidebar } from './Sidebar'
import { PageView } from './PageView'
import { HomeView } from './HomeView'
import { RightPanel } from './RightPanel'
import { Palette } from './Palette'
import { PublishButton } from './PublishButton'
import { Mark } from './Mark'

export function QuireWorkspace({ workspaceId }: { workspaceId: Id<'workspaces'> }) {
  return (
    <StoreProvider workspaceId={workspaceId}>
      <Shell workspaceId={workspaceId} />
    </StoreProvider>
  )
}

function Shell({ workspaceId }: { workspaceId: Id<'workspaces'> }) {
  const router = useRouter()
  const {
    state, setState, toasts, toast, openPage, goHome, goTrash, addPage, updatePage,
    trashPage, restorePage, deleteForever, duplicatePage, setWorkspace,
    savedAt, loading, importPages, resetWorkspace,
  } = useStore()

  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 1180)
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 900)
  const [mobileSidebar, setMobileSidebar] = useState(false)
  const [isNarrow, setIsNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 900)
  const [topMenu, setTopMenu] = useState(false)
  const [savePending, setSavePending] = useState(false)
  const saveTimerRef = useRef<number | null>(null)
  const { theme: nextTheme, setTheme: setNextTheme } = useTheme()
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [trashQuery, setTrashQuery] = useState('')
  const [wsNameDraft, setWsNameDraft] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  const activePage: Page | null = useMemo(
    () => state.pages.find((p) => p.id === state.activePageId && !p.trashed) ?? null,
    [state.pages, state.activePageId],
  )

  const trashedActivePage: Page | null = useMemo(
    () => state.pages.find((p) => p.id === state.activePageId && p.trashed) ?? null,
    [state.pages, state.activePageId],
  )

  /* auto-close sidebar when crossing into mobile widths */
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    setIsNarrow(mq.matches)
    const onChange = (e: MediaQueryListEvent) => {
      setIsNarrow(e.matches)
      if (e.matches) {
        setSidebarOpen(false)
        setMobileSidebar(false)
      } else setSidebarOpen(true)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  /* close the connections panel when shrinking to overlay widths */
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1180px)')
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setPanelOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  /* hash deep-linking: apply on mount + on back/forward or pasted #/page/... links */
  useEffect(() => {
    if (loading) return
    const applyHash = () => {
      const pid = location.hash.match(/^#\/page\/([\w-]+)$/)?.[1]
      setState((s) => {
        if (pid && s.pages.some((p) => p.id === pid)) return { ...s, activePageId: pid, surface: 'page' }
        /* The initial history entry (workspace URL with no hash) is Home.
           Without this, Browser Back from the first page you open lands on
           that no-hash entry and the view never leaves the page. */
        if (location.hash === '' || location.hash === '#') return { ...s, surface: 'home' }
        if (location.hash === '#/trash') return { ...s, surface: 'trash' }
        if (location.hash === '#/home') return { ...s, surface: 'home' }
        return s
      })
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    window.addEventListener('popstate', applyHash)
    return () => {
      window.removeEventListener('hashchange', applyHash)
      window.removeEventListener('popstate', applyHash)
    }
  }, [loading, setState])

  const downloadPage = useCallback(
    (p: Page) => {
      download(
        `${(p.title || 'untitled').replace(/[^\w\- ]+/g, '').trim() || 'untitled'}.md`,
        pageToMarkdown(p),
        'text/markdown',
      )
      toast(`Downloaded “${p.title || 'Untitled'}”`)
    },
    [toast],
  )

  /* global shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const target = e.target as HTMLElement
      const typing =
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        return
      }
      if (mod && e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        addPage('blank')
        return
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault()
        goHome()
        return
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (state.surface === 'page' && activePage) downloadPage(activePage)
        return
      }
      if (e.key === '?' && !typing) {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false)
        setShortcutsOpen(false)
        setSettingsOpen(false)
        setTopMenu(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [addPage, goHome, activePage, downloadPage, state.surface])

  /* Keep next-themes in step with the workspace theme. The store drives the
     Quire UI via `data-theme`, but the root ThemeProvider (attribute="class",
     storageKey="noted-theme") would otherwise keep its own light/dark class
     and the two sources of truth diverge (e.g. data-theme="dark" with
     class="light" and no noted-theme stored). */
  useEffect(() => {
    const resolved = state.workspace.resolvedTheme ?? (state.workspace.theme === 'dark' ? 'dark' : 'light')
    if (nextTheme !== resolved) setNextTheme?.(resolved)
  }, [state.workspace.resolvedTheme, state.workspace.theme, nextTheme, setNextTheme])

  /* "Saving…" flip: the store stamps savedAt only after a debounced write
     lands (and stamps it immediately for some field updates), so track edit
     activity inside the page ourselves. Cleared when savedAt next changes,
     or after a quiet timeout — database cells save through their own
     mutation and never touch savedAt. With nothing pending we show Saved
     (including right after load, before any edit has happened). */
  useEffect(() => {
    const onInput = (e: Event) => {
      const t = e.target as HTMLElement | null
      if (!t?.closest?.('.page-doc')) return
      setSavePending(true)
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = window.setTimeout(() => setSavePending(false), 3000)
    }
    window.addEventListener('input', onInput, true)
    return () => {
      window.removeEventListener('input', onInput, true)
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (savedAt) setSavePending(false)
  }, [savedAt])

  const crumbs: Page[] = useMemo(() => {
    const chain: Page[] = []
    let cur: Page | undefined = activePage ?? undefined
    const seen = new Set<string>()
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id)
      chain.unshift(cur)
      cur = cur.parentId ? state.pages.find((p) => p.id === cur!.parentId) : undefined
    }
    return chain
  }, [activePage, state.pages])

  const exportAll = () => {
    download('quire-workspace.json', JSON.stringify(state, null, 2), 'application/json')
    toast('Workspace exported — keep it safe')
  }

  const importAll = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as typeof state
        if (!parsed.workspace || !Array.isArray(parsed.pages)) throw new Error('bad')
        void importPages(parsed.pages)
        setSettingsOpen(false)
      } catch {
        toast("That file doesn't look like a Quire backup")
      }
    }
    reader.readAsText(file)
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, background: 'var(--paper)', color: 'var(--ink-2)' }}>
        <Mark size={44} />
        <p style={{ fontFamily: 'var(--serif)', fontSize: 20, margin: 0 }}>Opening your workspace…</p>
      </div>
    )
  }

  const trashed = state.pages.filter((p) => p.trashed)

  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        mobileOpen={mobileSidebar}
        setMobileOpen={setMobileSidebar}
        onToggleSidebar={() => {
          if (window.innerWidth <= 900) setMobileSidebar((v) => !v)
          else setSidebarOpen((v) => !v)
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onViewLanding={() => router.push('/')}
        onClose={() => setMobileSidebar(false)}
      />

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle sidebar"
            style={{ display: isNarrow ? 'none' : undefined }}
            onClick={() => {
              if (window.innerWidth <= 900) setMobileSidebar((v) => !v)
              else setSidebarOpen((v) => !v)
            }}
          >
            <PanelLeft size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Open navigation on small screens"
            style={{ display: isNarrow ? undefined : 'none' }}
            onClick={() => setMobileSidebar(true)}
          >
            <Menu size={17} />
          </button>

          {state.surface === 'page' && activePage ? (
            <nav className="crumb" aria-label="Breadcrumb">
              <button type="button" onClick={goHome} title="Home">
                <Home size={14} /> Home
              </button>
              {crumbs.map((c, i) => (
                <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                  <ChevronRight size={13} style={{ color: 'var(--ink-3)', flex: 'none' }} />
                  <button
                    type="button"
                    className={i === crumbs.length - 1 ? 'here' : ''}
                    onClick={() => openPage(c.id)}
                    title={c.title || 'Untitled'}
                  >
                    <span aria-hidden="true">{c.icon}</span> {c.title || 'Untitled'}
                  </button>
                </span>
              ))}
            </nav>
          ) : state.surface === 'trash' ? (
            <nav className="crumb" aria-label="Breadcrumb">
              <span style={{ color: 'var(--ink)', fontWeight: 600 }}>Trash</span>
            </nav>
          ) : (
            <nav className="crumb" aria-label="Breadcrumb">
              <span style={{ color: 'var(--ink)', fontWeight: 600 }}>Home</span>
            </nav>
          )}

          <span className="spacer" />

          {state.surface === 'page' && activePage && (
            <>
              <span className="saved-ind" title="Notes save automatically">
                <span className="saved-dot" aria-hidden="true" />
                <span className="saved-txt">{savePending ? 'Saving…' : 'Saved'}</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={activePage.favorite ? 'Remove from favorites' : 'Add to favorites'}
                onClick={() => updatePage(activePage.id, { favorite: !activePage.favorite })}
              >
                <Star
                  size={17}
                  fill={activePage.favorite ? 'currentColor' : 'none'}
                  style={activePage.favorite ? { color: 'var(--gold)' } : undefined}
                />
              </button>
              <PublishButton page={activePage} workspaceId={workspaceId} />
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Page actions"
                  aria-expanded={topMenu}
                  onClick={() => setTopMenu((v) => !v)}
                >
                  <MoreHorizontal size={18} />
                </button>
                {topMenu && (
                  <div className="dropdown" style={{ right: 0, top: 'calc(100% + 6px)' }} role="menu">
                    <div className="menu-head">{activePage.title || 'Untitled'}</div>
                    <button
                      type="button"
                      className="menu-item"
                      onClick={() => {
                        duplicatePage(activePage.id)
                        setTopMenu(false)
                      }}
                    >
                      <Copy size={14} /> Duplicate page
                    </button>
                    <button
                      type="button"
                      className="menu-item"
                      onClick={() => {
                        downloadPage(activePage)
                        setTopMenu(false)
                      }}
                    >
                      <Download size={14} /> Download as Markdown
                    </button>
                    <div className="menu-sep" />
                    <button
                      type="button"
                      className="menu-item danger"
                      onClick={() => {
                        trashPage(activePage.id)
                        setTopMenu(false)
                        toast(`Moved “${activePage.title || 'Untitled'}” to trash`)
                      }}
                    >
                      <Trash2 size={14} /> Move to trash
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label={panelOpen ? 'Hide connections panel' : 'Show connections panel'}
                aria-pressed={panelOpen}
                onClick={() => setPanelOpen((v) => !v)}
              >
                <PanelRight size={17} style={panelOpen ? { color: 'var(--q-accent)' } : undefined} />
              </button>
            </>
          )}
        </header>

        <div className="workspace-scroll" key={`${state.surface}-${activePage?.id ?? trashedActivePage?.id ?? ''}`}>
          {state.surface === 'home' && <HomeView />}

          {state.surface === 'page' && activePage && <PageView page={activePage} />}

          {state.surface === 'page' && trashedActivePage && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 20px',
                  background: 'color-mix(in srgb, var(--coral) 13%, var(--surface))',
                  borderBottom: '1px solid var(--line)',
                  fontSize: 14,
                }}
              >
                <span style={{ fontWeight: 600 }}>This page is in the Trash.</span>
                <span style={{ flex: 1 }} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => restorePage(trashedActivePage.id)}>
                  Restore page
                </button>
                {confirmDelete === trashedActivePage.id ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-accent btn-sm"
                      style={{ background: 'var(--coral)', color: '#fff' }}
                      onClick={() => {
                        deleteForever(trashedActivePage.id)
                        setConfirmDelete(null)
                        goHome()
                      }}
                    >
                      Delete forever
                    </button>
                    <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirmDelete(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-quiet btn-sm"
                    style={{ color: 'var(--coral)' }}
                    onClick={() => setConfirmDelete(trashedActivePage.id)}
                  >
                    Delete forever
                  </button>
                )}
              </div>
              <PageView page={trashedActivePage} />
            </>
          )}

          {state.surface === 'page' && !activePage && !trashedActivePage && (
            <div className="empty-state">
              <div className="big" aria-hidden="true">📄</div>
              <h3>This page is gone</h3>
              <p>It may have been moved to trash. Everything in trash can be restored.</p>
              <button type="button" className="btn btn-primary" onClick={goTrash}>
                Open trash
              </button>
            </div>
          )}

          {state.surface === 'trash' && (
            <div className="home" style={{ maxWidth: 720 }}>
              <h1>Trash</h1>
              <p className="date-line">Deleted pages wait here until you restore or erase them for good.</p>
              {trashed.length > 0 && (
                <>
                  <div className="db-search" style={{ marginBottom: 16, maxWidth: 340 }}>
                    <Search size={14} />
                    <input
                      value={trashQuery}
                      onChange={(e) => setTrashQuery(e.target.value)}
                      placeholder="Filter by document title…"
                      aria-label="Filter trash by title"
                      style={{ width: '100%' }}
                    />
                  </div>
                  {trashQuery.trim() &&
                    !trashed.some((p) => p.title.toLowerCase().includes(trashQuery.trim().toLowerCase())) && (
                      <p style={{ color: 'var(--ink-3)', fontSize: 14 }}>No documents found.</p>
                    )}
                </>
              )}
              {trashed.length === 0 ? (
                <div className="empty-state" style={{ padding: '40px 10px' }}>
                  <div className="big" aria-hidden="true">🗑️</div>
                  <h3>Trash is empty</h3>
                  <p>Nothing deleted. Pages you move to trash will show up here.</p>
                  <button type="button" className="btn btn-ghost" onClick={goHome}>
                    Back home
                  </button>
                </div>
              ) : (
                trashed
                  .filter((p) => p.title.toLowerCase().includes(trashQuery.trim().toLowerCase()))
                  .map((p) => (
                  <div
                    key={p.id}
                    className="trash-row"
                    style={{ cursor: 'pointer' }}
                    onClick={() => openPage(p.id)}
                    title="Open page"
                  >
                    <span style={{ fontSize: 20 }} aria-hidden="true">{p.icon || '📄'}</span>
                    <span className="grow">
                      <span className="tt">{p.title || 'Untitled'}</span>
                      <span className="tm" style={{ display: 'block' }}>
                        Edited {new Date(p.updatedAt).toLocaleDateString()}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        restorePage(p.id)
                      }}
                    >
                      Restore
                    </button>
                    {confirmDelete === p.id ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-accent btn-sm"
                          style={{ background: 'var(--coral)', color: '#fff' }}
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteForever(p.id)
                            setConfirmDelete(null)
                          }}
                        >
                          Delete forever
                        </button>
                        <button
                          type="button"
                          className="btn btn-quiet btn-sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            setConfirmDelete(null)
                          }}
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-quiet btn-sm"
                        style={{ color: 'var(--coral)' }}
                        onClick={(e) => {
                          e.stopPropagation()
                          setConfirmDelete(p.id)
                        }}
                      >
                        Delete forever
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {state.surface === 'page' && activePage && <RightPanel page={activePage} open={panelOpen} />}
      {state.surface === 'page' && !activePage && trashedActivePage && (
        <RightPanel page={trashedActivePage} open={panelOpen} />
      )}

      <Palette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {shortcutsOpen && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShortcutsOpen(false)
          }}
          role="dialog"
          aria-label="Keyboard shortcuts"
        >
          <div className="modal">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Keyboard size={20} style={{ color: 'var(--q-accent)' }} />
              <h2 style={{ margin: 0 }}>Keyboard shortcuts</h2>
              <span style={{ flex: 1 }} />
              <button type="button" className="icon-btn" aria-label="Close shortcuts" onClick={() => setShortcutsOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <p className="sub">Everything above the mouse. On Mac, read Ctrl as ⌘.</p>
            {(
              [
                ['Search & jump to any page', ['Ctrl', 'K']],
                ['New page', ['Ctrl', 'Alt', 'N']],
                ['Go Home', ['Ctrl', 'Shift', 'H']],
                ['Download page as Markdown', ['Ctrl', 'S']],
                ['This shortcuts panel', ['?']],
                ['Close menus & dialogs', ['Esc']],
                ['New block (while writing)', ['Enter']],
                ['Open the block menu', ['/']],
                ['Heading — type, then space', ['#', 'Space']],
                ['Bullet list', ['-', 'Space']],
                ['To-do checkbox', ['[]', 'Space']],
                ['Link pages together', ['[[', 'name', ']]']],
                ['Delete / merge block', ['Backspace at start']],
                ['Move between blocks', ['↑', '↓']],
              ] as [string, string[]][]
            ).map(([label, keys]) => (
              <div key={label} className="sc-row">
                <span>{label}</span>
                <span className="keys">
                  {keys.map((k) => (
                        <span key={k} className="kbd">
                          {k}
                        </span>
                      ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {settingsOpen && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false)
          }}
          role="dialog"
          aria-label="Settings"
        >
          <div className="modal">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ margin: 0 }}>Settings</h2>
              <span style={{ flex: 1 }} />
              <button type="button" className="icon-btn" aria-label="Close settings" onClick={() => setSettingsOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <p className="sub">Your workspace is backed by Convex. Export makes a portable Quire backup file.</p>

            <div className="field">
              <label htmlFor="ws-name">Workspace name</label>
              <input
                id="ws-name"
                value={wsNameDraft ?? state.workspace.name}
                onChange={(e) => setWsNameDraft(e.target.value)}
                onBlur={() => {
                  const v = wsNameDraft?.trim()
                  if (v && v !== state.workspace.name) setWorkspace({ name: v })
                  setWsNameDraft(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="ws-user">Signed in as</label>
              <input id="ws-user" value={state.workspace.userEmail ?? state.workspace.userName} readOnly disabled />
            </div>

            <div className="sc-row" style={{ marginBottom: 14 }}>
              <span>Appearance</span>
              <span className="view-seg">
                <button
                  type="button"
                  className={state.workspace.theme === 'light' ? 'on' : ''}
                  onClick={() => setWorkspace({ theme: 'light' })}
                >
                  <Sun size={14} /> Light
                </button>
                <button
                  type="button"
                  className={state.workspace.theme === 'dark' ? 'on' : ''}
                  onClick={() => setWorkspace({ theme: 'dark' })}
                >
                  <Moon size={14} /> Dark
                </button>
                <button
                  type="button"
                  className={state.workspace.theme === 'system' ? 'on' : ''}
                  onClick={() => setWorkspace({ theme: 'system' })}
                >
                  <Laptop size={14} /> System
                </button>
              </span>
            </div>

            <div className="sc-row">
              <span>
                {state.pages.filter((p) => !p.trashed).length} pages · auto-saved{' '}
                {savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'}
              </span>
              <span style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={exportAll}>
                  <Download size={14} /> Export
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => importRef.current?.click()}>
                  <Upload size={14} /> Import
                </button>
              </span>
            </div>
            <input
              ref={importRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) importAll(f)
                e.target.value = ''
              }}
            />

            <div className="sc-row" style={{ borderBottom: 'none' }}>
              <span>Revisit the welcome page</span>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  setSettingsOpen(false)
                  router.push('/')
                }}
              >
                View landing
              </button>
            </div>
            <div className="sc-row" style={{ borderBottom: 'none' }}>
              <span>Create another workspace</span>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  setSettingsOpen(false)
                  router.push('/workspace')
                }}
              >
                New workspace
              </button>
            </div>

            <div style={{ marginTop: 20, borderTop: '1px solid var(--line)', paddingTop: 18 }}>
              <p style={{ color: 'var(--coral)', fontWeight: 700, margin: '0 0 6px', fontSize: 14.5 }}>Danger zone</p>
              <p style={{ color: 'var(--ink-2)', fontSize: 13.5, margin: '0 0 12px' }}>
                Archiving moves every page in this workspace to Trash. You can restore them from there.
              </p>
              <button
                type="button"
                className="btn btn-sm"
                style={{ border: '1px solid var(--coral)', color: 'var(--coral)', background: 'transparent' }}
                onClick={() => {
                  if (confirm('Archive every page in this workspace?')) void resetWorkspace()
                }}
              >
                <RotateCcw size={14} /> Archive all pages
              </button>
            </div>
          </div>
        </div>
      )}

      <Toasts toasts={toasts} />
    </div>
  )
}

function Toasts({ toasts }: { toasts: { id: string; msg: string }[] }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <Check size={15} style={{ color: 'var(--green)', flex: 'none' }} /> {t.msg}
        </div>
      ))}
    </div>
  )
}
