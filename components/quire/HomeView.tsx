'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useMemo, useRef, useState } from "react";
import { ArrowRight, Clock3, Plus, Star } from "lucide-react";
import { stripHtml, timeAgo, type Page } from "./model";
import { useStore } from "./store-convex";

const todayTitle = () =>
  new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function HomeView() {
  const { state, openPage, addPage, updatePage } = useStore();
  const [capture, setCapture] = useState("");
  const journalGuardRef = useRef(0);
  const { pages, workspace } = state;

  const live = useMemo(() => pages.filter((p) => !p.trashed), [pages]);
  const recent = useMemo(() => [...live].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6), [live]);
  const favorites = useMemo(() => live.filter((p) => p.favorite), [live]);
  const totalWords = useMemo(
    () => live.reduce((acc, p) => acc + (p.kind === "doc" ? p.blocks.map((b) => stripHtml(b.html)).join(" ").split(/\s+/).filter(Boolean).length : 0), 0),
    [live],
  );
  const openTodos = useMemo(
    () => live.flatMap((p) => (p.kind === "doc" ? p.blocks.filter((b) => b.type === "todo" && !b.checked).map((b) => ({ page: p, block: b })) : [])).slice(0, 5),
    [live],
  );

  const openTodaysJournal = () => {
    const existing = live.find((p) => p.title === todayTitle());
    if (existing) openPage(existing.id);
    /* Creation is async: until the new journal lands in `live`, a second
       click would create a duplicate. Ignore repeat requests briefly. */
    else if (Date.now() - journalGuardRef.current > 5000) {
      journalGuardRef.current = Date.now();
      addPage("journal");
    }
  };

  const submitCapture = () => {
    const t = capture.trim();
    if (!t) return;
    addPage("blank", { title: t });
    setCapture("");
  };

  const snippet = (p: Page) =>
    p.kind === "database"
      ? `${p.rows?.length ?? 0} row${(p.rows?.length ?? 0) === 1 ? "" : "s"} · ${p.columns?.length ?? 0} column${(p.columns?.length ?? 0) === 1 ? "" : "s"}`
      : stripHtml(p.blocks.find((b) => ["text", "callout", "quote"].includes(b.type) && stripHtml(b.html))?.html ?? "") || "Empty page";

  const firstName = workspace.userName.trim().split(/\s+/)[0] || "";

  return (
    <div className="home">
      <h1>{greeting()}{firstName ? `, ${firstName}` : ""}.</h1>
      <p className="date-line">
        {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
        {" · "}{live.length} page{live.length === 1 ? "" : "s"} · {totalWords.toLocaleString()} words of thinking
      </p>

      <form className="capture" onSubmit={(e) => { e.preventDefault(); submitCapture(); }}>
        <Plus size={18} style={{ color: "var(--ink-3)", flex: "none" }} />
        <input
          value={capture}
          onChange={(e) => setCapture(e.target.value)}
          placeholder="Capture a thought — press Enter to make a page…"
          aria-label="Quick capture new page title"
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!capture.trim()}>Create page <ArrowRight size={14} /></button>
      </form>

      <section className="home-sec">
        <h2><Clock3 size={15} /> Recent <span className="grow" />
          <button type="button" className="btn-quiet btn btn-sm" onClick={openTodaysJournal}>+ Today's journal</button>
        </h2>
        {recent.length === 0 ? (
          <p style={{ color: "var(--ink-3)" }}>Nothing here yet — create your first page above.</p>
        ) : (
          <div className="recent-grid">
            {recent.map((p) => (
              <button key={p.id} type="button" className="recent-card" onClick={() => openPage(p.id)}>
                <span className="ric" aria-hidden="true">{p.icon || "📄"}</span>
                <span className="rt">{p.title || "Untitled"}</span>
                <span className="snippet">{snippet(p)}</span>
                <span className="rm">
                  {timeAgo(p.updatedAt)}
                  {p.tags.slice(0, 2).map((t) => <span key={t} className="chip" style={{ padding: "2px 8px", fontSize: 11 }}>#{t}</span>)}
                  {p.favorite && <Star size={12} fill="currentColor" style={{ color: "var(--gold)" }} />}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {favorites.length > 0 && (
        <section className="home-sec">
          <h2><Star size={15} fill="currentColor" style={{ color: "var(--gold)" }} /> Favorites</h2>
          {favorites.map((p) => (
            <button key={p.id} type="button" className="list-row" onClick={() => openPage(p.id)}>
              <span className="pic" aria-hidden="true">{p.icon || "📄"}</span>
              <span className="grow">{p.title || "Untitled"}</span>
              <span className="meta">{timeAgo(p.updatedAt)}</span>
            </button>
          ))}
        </section>
      )}

      {openTodos.length > 0 && (
        <section className="home-sec">
          <h2>Open to-dos across your notes</h2>
          {openTodos.map(({ page, block }) => (
            <div key={block.id} className="list-row" style={{ cursor: "default" }}>
              <button
                type="button"
                className={`todo-check ${block.checked ? "on" : ""}`}
                style={{ margin: 0 }}
                aria-label="Mark done"
                onClick={() => {
                  const next = page.blocks.map((bb) => bb.id === block.id ? { ...bb, checked: true } : bb);
                  updatePage(page.id, { blocks: next });
                }}
              />
              <button type="button" onClick={() => openPage(page.id)} style={{ background: "none", border: "none", textAlign: "left", flex: 1, minWidth: 0, fontSize: 15, color: "var(--ink)" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block" }}>{stripHtml(block.html) || "To-do"}</span>
                <span style={{ fontSize: 12.5, color: "var(--ink-3)" }}>in {page.title || "Untitled"}</span>
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="home-sec">
        <h2>Jump back in</h2>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addPage("blank")}><Plus size={14} /> Blank page</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addPage("project")}>🎯 Project plan</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addPage("reading")}>📚 Reading list</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => addPage("meeting")}>🗂️ Meeting notes</button>
        </div>
        <p style={{ fontSize: 13, color: "var(--ink-3)", marginTop: 16 }}>
          Tip: press <span className="kbd">Ctrl K</span> to search everything, <span className="kbd">Ctrl</span> <span className="kbd">Alt</span> <span className="kbd">N</span> for a new page, <span className="kbd">?</span> for all shortcuts.
        </p>
      </section>
    </div>
  );
}
