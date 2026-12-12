'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, FileText, Home, Moon, Plus, Search, Sun, Table2, Trash2 } from "lucide-react";
import { stripHtml, timeAgo } from "./model";
import { useStore } from "./store-convex";

interface Item {
  key: string;
  icon: React.ReactNode;
  title: string;
  kind: string;
  action: () => void;
  searchText: string;
  tagText?: string;
  dbText?: string;
}

const todayTitle = () =>
  new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, openPage, goHome, goTrash, addPage, setWorkspace, toast } = useStore();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef<{ x: number; y: number } | null>(null);
  const openedAtRef = useRef(0);
  const journalGuardRef = useRef(0);

  useEffect(() => {
    if (open) {
      setQ("");
      setIndex(0);
      openedAtRef.current = Date.now();
      mouseRef.current = null;
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const live = state.pages.filter((p) => !p.trashed);
    const pageItems: Item[] = live.map((p) => ({
      key: p.id,
      icon: <span className="pic" aria-hidden="true">{p.icon || "📄"}</span>,
      title: p.title || "Untitled",
      kind: p.kind === "database" ? "Database" : "Page",
      action: () => openPage(p.id),
      tagText: p.tags.join(" ").toLowerCase(),
      /* Deep body text and database cell/column text are scored in separate
         tiers (body above database cells), so keep them apart instead of
         lumping both into one searchText bucket. */
      searchText: `${p.title} ${p.tags.join(" ")} ${p.kind === "doc" ? p.blocks.map((b) => stripHtml(b.html)).join(" ") : ""}`.toLowerCase(),
      dbText: p.kind === "database" ? `${(p.columns ?? []).map((c) => c.name).join(" ")} ${(p.rows ?? []).flatMap((r) => Object.values(r.cells).map(String)).join(" ")}`.toLowerCase() : "",
    }));
    const commands: Item[] = [
      { key: "cmd-new", icon: <Plus size={17} />, title: "New page", kind: "Command", action: () => addPage("blank"), searchText: "new page create blank note" },
      { key: "cmd-new-db", icon: <Table2 size={17} />, title: "New reading/database page", kind: "Command", action: () => addPage("reading"), searchText: "new database table reading tracker list" },
      { key: "cmd-journal", icon: <span className="pic">☀️</span>, title: "New daily journal", kind: "Command", action: () => { const existing = state.pages.find((p) => !p.trashed && p.title === todayTitle()); if (existing) openPage(existing.id); else if (Date.now() - journalGuardRef.current > 5000) { journalGuardRef.current = Date.now(); addPage("journal"); } }, searchText: "journal today daily diary" },
      { key: "cmd-home", icon: <Home size={17} />, title: "Go to Home", kind: "Command", action: () => goHome(), searchText: "home dashboard recent favorites" },
      { key: "cmd-theme", icon: (state.workspace.resolvedTheme ?? state.workspace.theme) === "dark" ? <Sun size={17} /> : <Moon size={17} />, title: `Switch to ${(state.workspace.resolvedTheme ?? state.workspace.theme) === "dark" ? "light" : "dark"} appearance`, kind: "Command", action: () => setWorkspace({ theme: (state.workspace.resolvedTheme ?? state.workspace.theme) === "dark" ? "light" : "dark" }), searchText: "theme dark light appearance toggle" },
      { key: "cmd-trash", icon: <Trash2 size={17} />, title: "Open Trash", kind: "Command", action: () => goTrash(), searchText: "trash deleted bin restore" },
    ];
    const query = q.trim().toLowerCase();
    /* "#tag" searches should hit tags (stored without the #). */
    const bareQuery = query.replace(/^#+/, "");
    const all = [...pageItems, ...commands];
    if (!query) return all.slice(0, 24);
    const scored = all
      .map((it) => {
        const title = it.title.toLowerCase();
        let score = 0;
        /* Ranking: title prefix > title substring > tag > deep body text
           (including command keywords) > database columns/cells. */
        if (title.startsWith(query)) score = 5;
        else if (title.includes(query)) score = 4;
        else if (bareQuery && it.tagText && it.tagText.includes(bareQuery)) score = 3;
        else if (it.searchText.includes(query)) score = 2;
        else if (it.dbText && it.dbText.includes(query)) score = 1;
        return { it, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    return scored.map((x) => x.it).slice(0, 24);
  }, [state.pages, state.workspace.theme, q, openPage, addPage, goHome, goTrash, setWorkspace]);

  useEffect(() => { setIndex(0); }, [q]);

  useEffect(() => {
    const el = listRef.current?.children[index] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, Math.max(items.length - 1, 0))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const it = items[index];
      if (it) { it.action(); onClose(); }
      else if (q.trim()) {
        // create a page with that title
        addPage("blank", { title: q.trim() } as { title: string });
        toast(`Created “${q.trim()}”`);
        onClose();
      }
    } else if (e.key === "Escape") onClose();
  };

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-label="Search and commands">
      <div className="palette">
        <div className="palette-input-row">
          <Search size={19} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search pages, or type to create a new one…"
            aria-label="Search pages and commands"
          />
          <span className="kbd">esc</span>
        </div>
        <div className="palette-list" ref={listRef} role="listbox" onMouseMove={(e) => { mouseRef.current = { x: e.clientX, y: e.clientY }; }}>
          {items.length === 0 && (
            <button type="button" className="palette-item sel" onClick={() => { addPage("blank", { title: q.trim() } as { title: string }); onClose(); }}>
              <Plus size={17} /> <span className="pt">Create page “{q.trim()}”</span> <span className="pk">Enter</span>
            </button>
          )}
          {items.map((it, i) => (
            <button
              key={it.key} type="button" role="option" aria-selected={i === index}
              className={`palette-item ${i === index ? "sel" : ""}`}
              onMouseEnter={(e) => {
                // Ignore hover generated by list scrolling under a stationary mouse
                // (e.g. scrollIntoView after ArrowDown) — only real mouse movement counts.
                // Also ignore the first enter fired when the palette mounts under a
                // stationary cursor: record the position (so later scroll-induced
                // enters at the same coords are ignored too) but don't steal the
                // keyboard selection.
                const last = mouseRef.current;
                mouseRef.current = { x: e.clientX, y: e.clientY };
                if (last && e.clientX === last.x && e.clientY === last.y) return;
                if (!last && Date.now() - openedAtRef.current < 150) return;
                setIndex(i);
              }}
              onClick={() => { it.action(); onClose(); }}
            >
              {it.icon}
              <span className="pt">{it.title}</span>
              <span className="pk">{it.kind}</span>
              {i === index && <CornerDownLeft size={14} style={{ color: "var(--ink-3)" }} />}
            </button>
          ))}
          {q.trim() && items.length > 0 && (
            <button type="button" className="palette-item" onClick={() => { addPage("blank", { title: q.trim() } as { title: string }); toast(`Created “${q.trim()}”`); onClose(); }}>
              <Plus size={17} /> <span className="pt">Create new page “{q.trim()}”</span>
            </button>
          )}
        </div>
        <div className="palette-foot">
          <span><span className="kbd">↑↓</span> navigate</span>
          <span><span className="kbd">↵</span> open</span>
          <span><span className="kbd">esc</span> close</span>
          <span style={{ marginLeft: "auto" }}>
            <FileText size={12} style={{ verticalAlign: "-2px" }} /> {state.pages.filter((p) => !p.trashed).length} pages · last edited {state.pages.filter((p) => !p.trashed).sort((a, b) => b.updatedAt - a.updatedAt)[0] ? timeAgo(state.pages.filter((p) => !p.trashed).sort((a, b) => b.updatedAt - a.updatedAt)[0]!.updatedAt) : "—"}
          </span>
        </div>
      </div>
    </div>
  );
}
