'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useEffect, useRef, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import {
  Check, ChevronDown, ChevronRight, Copy, Download, Globe, HelpCircle, Home, LogOut, Moon, MoreHorizontal,
  PanelLeft, Plus, RotateCcw, Search, Settings, Share2, SquarePen, Star, Sun, Trash2, Upload, X,
} from "lucide-react";
import { childrenOf, download, type Page, type TemplateKey } from "./model";
import { useStore } from "./store-convex";
import { Mark } from "./Mark";

export function Sidebar({
  open, onClose, onToggleSidebar, onOpenPalette, onOpenShortcuts, onOpenSettings, onViewLanding, mobileOpen, setMobileOpen,
}: {
  open: boolean;
  onClose?: () => void;
  onToggleSidebar: () => void;
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
  onViewLanding: () => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const {
    state, openPage, goHome, goTrash, addPage, updatePage, trashPage, duplicatePage,
    setWorkspace, toast, importPages, resetWorkspace, workspaceId,
  } = useStore();
  const workspaces = useQuery(api.documents.getWorkspaces);
  const { signOut } = useAuthActions();
  const router = useRouter();
  const { workspace, pages, activePageId, surface } = state;
  const [wsMenu, setWsMenu] = useState(false);
  const [newMenu, setNewMenu] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  const [rowMenuUp, setRowMenuUp] = useState(false);
  const [coarsePointer, setCoarsePointer] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /* Touch devices have no hover to reveal row actions; show them always there. */
  useEffect(() => {
    const mq = window.matchMedia("(hover: none)");
    const update = () => setCoarsePointer(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  /* Open the row menu upward when there isn't room for it below the row
     (bottom of the scroll area), otherwise the lower items are clipped. */
  const openRowMenu = (e: { currentTarget: HTMLElement }, id: string) => {
    if (rowMenu === id) { setRowMenu(null); return; }
    const row = e.currentTarget.closest(".page-row");
    const rr = row?.getBoundingClientRect();
    const sr = row?.closest(".side-scroll")?.getBoundingClientRect();
    const bottomLimit = sr ? sr.bottom : window.innerHeight;
    setRowMenuUp(!!rr && rr.bottom + 276 > bottomLimit);
    setRowMenu(id);
  };

  /* Close local menus on Escape or outside click (rename input handles its own Escape) */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setWsMenu(false); setNewMenu(false); setRowMenu(null); }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".ws-head")) setWsMenu(false);
      if (!t.closest(".new-page-row")) setNewMenu(false);
      if (!t.closest(".page-row")) setRowMenu(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, []);

  const trashCount = pages.filter((p) => p.trashed).length;
  const favorites = pages.filter((p) => !p.trashed && p.favorite);
  const roots = childrenOf(pages, null);

  const pick = (id: string) => {
    openPage(id);
    if (onClose) onClose();
    setMobileOpen(false);
  };

  const toggleExpand = (id: string, currentlyOpen: boolean) => setExpanded((e) => ({ ...e, [id]: !currentlyOpen }));

  const renderTree = (list: Page[], depth: number): React.ReactNode =>
    list.map((p) => {
      const kids = childrenOf(pages, p.id);
      const isOpen = expanded[p.id] ?? depth === 0;
      const isActive = surface === "page" && activePageId === p.id;
      return (
        <div key={p.id}>
          <div className="page-row" onMouseLeave={() => { if (rowMenu === p.id) setRowMenu(null); }}>
            <div className="page-tree-item" style={{ paddingLeft: depth * 14 }}>
              {kids.length > 0 ? (
                <button type="button" className="tree-toggle" onClick={() => toggleExpand(p.id, isOpen)} aria-label={isOpen ? "Collapse" : "Expand"}>
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              ) : (
                <span className="tree-toggle" aria-hidden="true"><span className="spacer" /></span>
              )}
              {renaming === p.id ? (
                <input
                  autoFocus defaultValue={p.title} aria-label="Rename page"
                  style={{ flex: 1, minWidth: 0, border: "1px solid var(--q-accent)", borderRadius: 5, padding: "3px 7px", fontSize: 14, background: "var(--surface)" }}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => { const v = e.target.value.trim(); updatePage(p.id, { title: v || "Untitled" }); setRenaming(null); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") setRenaming(null);
                  }}
                />
              ) : (
                <button type="button" className={`page-link ${isActive ? "active" : ""}`} onClick={() => pick(p.id)}>
                  <span className="pic" aria-hidden="true">{p.icon || "📄"}</span>
                  <span className="ptt">{p.title || "Untitled"}</span>
                </button>
              )}
              <span className="page-row-menu" style={coarsePointer ? { opacity: 1 } : undefined}>
                <button type="button" className="icon-btn" aria-label={`Add subpage to ${p.title || "Untitled"}`} onClick={() => { const np = addPage("blank", { parentId: p.id }); setExpanded((e) => ({ ...e, [p.id]: true })); setMobileOpen(false); void np; }}><Plus size={13} /></button>
                <button type="button" className="icon-btn" aria-label="Page options" onClick={(e) => openRowMenu(e, p.id)}><MoreHorizontal size={13} /></button>
              </span>
            </div>
            {rowMenu === p.id && (
              <div className="dropdown" style={rowMenuUp ? { right: 6, bottom: "calc(100% + 2px)" } : { right: 6, top: "calc(100% + 2px)" }} role="menu">
                <div className="menu-head">{p.title || "Untitled"}</div>
                <button type="button" className="menu-item" onClick={() => { updatePage(p.id, { favorite: !p.favorite }); setRowMenu(null); }}>
                  <Star size={14} /> {p.favorite ? "Remove from favorites" : "Add to favorites"}
                </button>
                <button type="button" className="menu-item" onClick={() => { setRenaming(p.id); setRowMenu(null); }}>
                  <SquarePen size={14} /> Rename
                </button>
                <button type="button" className="menu-item" onClick={() => { duplicatePage(p.id); setRowMenu(null); setMobileOpen(false); }}>
                  <Copy size={14} /> Duplicate
                </button>
                <button type="button" className="menu-item" onClick={() => {
                  const url = `${location.origin}${location.pathname}#/page/${p.id}`;
                  navigator.clipboard?.writeText(url).catch(() => undefined);
                  toast("Link copied"); setRowMenu(null);
                }}>
                  <Share2 size={14} /> Copy link
                </button>
                <button type="button" className="menu-item" onClick={() => { addPage("blank", { parentId: p.id }); setExpanded((e) => ({ ...e, [p.id]: true })); setRowMenu(null); setMobileOpen(false); }}>
                  <Plus size={14} /> Add subpage
                </button>
                <div className="menu-sep" />
                <button type="button" className="menu-item danger" onClick={() => { trashPage(p.id); setRowMenu(null); toast(`Moved “${p.title || "Untitled"}” to trash`); }}>
                  <Trash2 size={14} /> Move to trash
                </button>
              </div>
            )}
          </div>
          {isOpen && kids.length > 0 && <div>{renderTree(kids, depth + 1)}</div>}
        </div>
      );
    });

  const exportAll = () => {
    download("quire-workspace.json", JSON.stringify(state, null, 2), "application/json");
    toast("Workspace exported");
  };

  const importAll = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as typeof state;
        if (!parsed.workspace || !Array.isArray(parsed.pages)) throw new Error("bad file");
        void importPages(parsed.pages);
      } catch {
        toast("That file doesn't look like a Quire backup");
      }
    };
    reader.readAsText(file);
  };

  const newFromTemplate = (key: TemplateKey) => {
    addPage(key);
    setNewMenu(false);
    setMobileOpen(false);
  };

  const shownOnMobile = mobileOpen;
  const effectiveOpen = open || shownOnMobile;

  return (
    <>
      {shownOnMobile && <div className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${effectiveOpen ? "" : "closed"}`} aria-label="Workspace sidebar">
        <div className="ws-head" style={{ position: "relative" }}>
          <button type="button" className="ws-btn" onClick={() => setWsMenu((v) => !v)} aria-haspopup="menu" aria-expanded={wsMenu}>
            <span className="ws-avatar" aria-hidden="true" style={{ overflow: "hidden" }}>
              {workspace.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={workspace.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                (workspace.name || "M")[0]?.toUpperCase()
              )}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="ws-name" style={{ display: "block" }}>{workspace.name}</span>
              <span className="ws-sub" style={{ display: "block" }}>{workspace.userName}</span>
            </span>
            <ChevronDown size={15} style={{ color: "var(--ink-3)" }} />
          </button>
          {wsMenu && (
            <div className="dropdown" style={{ left: 12, top: "calc(100% - 4px)", minWidth: 248 }} role="menu">
              <div className="menu-head">Workspace</div>
              {workspace.userEmail && (
                <div style={{ padding: "0 9px 4px", fontSize: 12.5, color: "var(--ink-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {workspace.userEmail}
                </div>
              )}
              <div style={{ maxHeight: 180, overflowY: "auto" }}>
                {workspaces === undefined ? (
                  <div className="menu-item" style={{ color: "var(--ink-3)", cursor: "default" }}>Loading workspaces…</div>
                ) : (
                  workspaces.map((w) => (
                    <button
                      key={w._id}
                      type="button"
                      className="menu-item"
                      onClick={() => { setWsMenu(false); if (w._id !== workspaceId) router.push(`/workspace/${w._id}`); }}
                    >
                      <span className="ws-avatar" style={{ width: 22, height: 22, fontSize: 12, borderRadius: 6, overflow: "hidden" }} aria-hidden="true">
                        {w.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={w.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          (w.name || "M")[0]?.toUpperCase()
                        )}
                      </span>
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{w.name}</span>
                      {w._id === workspaceId && <Check size={14} style={{ color: "var(--q-accent)" }} />}
                    </button>
                  ))
                )}
              </div>
              <button type="button" className="menu-item" onClick={() => { setWsMenu(false); router.push("/workspace"); }}>
                <Plus size={14} /> Create workspace
              </button>
              <div className="menu-sep" />
              <button type="button" className="menu-item" onClick={() => { onOpenSettings(); setWsMenu(false); }}><Settings size={14} /> Settings & backup</button>
              <button type="button" className="menu-item" onClick={() => setWorkspace({ theme: (workspace.resolvedTheme ?? workspace.theme) === "dark" ? "light" : "dark" })}>
                {(workspace.resolvedTheme ?? workspace.theme) === "dark" ? <Sun size={14} /> : <Moon size={14} />} {(workspace.resolvedTheme ?? workspace.theme) === "dark" ? "Light appearance" : "Dark appearance"}
              </button>
              <button type="button" className="menu-item" onClick={() => { exportAll(); setWsMenu(false); }}><Download size={14} /> Export workspace</button>
              <button type="button" className="menu-item" onClick={() => { setWsMenu(false); fileRef.current?.click(); }}><Upload size={14} /> Import backup…</button>
              <div className="menu-sep" />
              <button type="button" className="menu-item" onClick={() => { onOpenShortcuts(); setWsMenu(false); }}><HelpCircle size={14} /> Keyboard shortcuts <span className="kbd" style={{ marginLeft: "auto" }}>?</span></button>
              <button type="button" className="menu-item" onClick={() => { setWsMenu(false); onViewLanding(); }}><Globe size={14} /> View landing page</button>
              <button type="button" className="menu-item" onClick={() => { if (confirm("Archive every page in this workspace? You can restore them from Trash.")) { void resetWorkspace(); } }}>
                <RotateCcw size={14} /> Archive all pages
              </button>
              <div className="menu-sep" />
              <button type="button" className="menu-item" onClick={() => { void signOut().then(() => router.push("/auth")); }}>
                <LogOut size={14} /> Sign out
              </button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importAll(f); e.target.value = ""; }} />
        </div>

        <div className="side-actions">
          <button type="button" className="side-action" onClick={onOpenPalette}>
            <Search size={16} /> <span className="grow">Search</span>
            <span className="right-hint"><span className="kbd">Ctrl</span><span className="kbd">K</span></span>
          </button>
          <button type="button" className={`side-action ${surface === "home" ? "active" : ""}`} onClick={() => { goHome(); setMobileOpen(false); }}>
            <Home size={16} /> <span className="grow">Home</span>
          </button>
          <button type="button" className="side-action" onClick={() => { onOpenSettings(); setMobileOpen(false); }}>
            <Settings size={16} /> <span className="grow">Settings</span>
          </button>
          <button type="button" className="side-action" onClick={() => { goTrash(); setMobileOpen(false); }}>
            <Trash2 size={16} /> <span className="grow">Trash</span>
            {trashCount > 0 && <span className="chip" style={{ padding: "2px 8px" }}>{trashCount}</span>}
          </button>
        </div>

        <div className="new-page-row" style={{ position: "relative" }}>
          <button type="button" className="new-page-btn" onClick={() => { addPage("blank"); setMobileOpen(false); }}>
            <Plus size={15} /> New page
          </button>
          <button type="button" className="icon-btn" style={{ background: "var(--surface-2)", border: "1px solid var(--line)", width: 38, height: 38, borderRadius: 10 }} aria-label="New page from template" aria-expanded={newMenu} onClick={() => setNewMenu((v) => !v)}>
            <ChevronDown size={16} />
          </button>
          {newMenu && (
            <div className="dropdown" style={{ left: 12, right: 12, top: "calc(100% + 6px)" }} role="menu">
              <div className="menu-head">New page from template</div>
              {([
                ["journal", "☀️", "Daily journal"], ["project", "🎯", "Project plan"], ["reading", "📚", "Reading list (database)"],
                ["meeting", "🗂️", "Meeting notes"], ["database", "📊", "Tracker database"],
              ] as [TemplateKey, string, string][]).map(([k, ic, label]) => (
                <button key={k} type="button" className="menu-item" onClick={() => newFromTemplate(k)}>
                  <span aria-hidden="true">{ic}</span> {label}
                </button>
              ))}
              <div className="menu-sep" />
              <button type="button" className="menu-item" onClick={() => setNewMenu(false)}><X size={14} /> Close</button>
            </div>
          )}
        </div>

        <nav className="side-scroll" aria-label="Pages">
          {favorites.length > 0 && (
            <>
              <div className="side-section-title">Favorites</div>
              {favorites.map((p) => (
                <button key={p.id} type="button" className={`page-link ${surface === "page" && activePageId === p.id ? "active" : ""}`} onClick={() => pick(p.id)} style={{ width: "100%" }}>
                  <span className="pic" aria-hidden="true">{p.icon || "📄"}</span>
                  <span className="ptt">{p.title || "Untitled"}</span>
                  <Star size={13} style={{ color: "var(--gold)", flex: "none" }} fill="currentColor" />
                </button>
              ))}
            </>
          )}

          <div className="side-section-title">
            Private
            <button type="button" aria-label="Add a page" onClick={() => { addPage("blank"); setMobileOpen(false); }}><Plus size={14} /></button>
          </div>
          {roots.length === 0 ? (
            <div className="side-empty">No pages yet.<br />Press <span className="kbd">Ctrl N</span> or tap New page to begin.</div>
          ) : renderTree(roots, 0)}
        </nav>

        <div className="side-foot">
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 4px" }}>
            <button type="button" onClick={onViewLanding} title="Go to the landing page" aria-label="Go to the Quire landing page"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "none", border: "none", padding: "2px 4px", borderRadius: 6 }}>
              <Mark size={18} />
              <span style={{ fontFamily: "var(--serif)", fontWeight: 600, fontSize: 14 }}>Quire</span>
            </button>
            <span style={{ flex: 1 }} />
            <button type="button" className="icon-btn" aria-label="Toggle sidebar" onClick={onToggleSidebar}><PanelLeft size={16} /></button>
            <button type="button" className="icon-btn" aria-label={(workspace.resolvedTheme ?? workspace.theme) === "dark" ? "Switch to light" : "Switch to dark"} onClick={() => setWorkspace({ theme: (workspace.resolvedTheme ?? workspace.theme) === "dark" ? "light" : "dark" })}>
              {(workspace.resolvedTheme ?? workspace.theme) === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button type="button" className="icon-btn" aria-label={surface === "trash" ? "Go to home" : "Open trash"} onClick={() => surface === "trash" ? goHome() : goTrash()}>
              <Trash2 size={16} />
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--ink-3)", padding: "0 4px" }}>
            {pages.filter((p) => !p.trashed).length} pages · auto-saved
          </div>
        </div>
      </aside>
    </>
  );
}
