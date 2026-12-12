'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useMemo, useState } from "react";
import { FileText, Link2, ListTree, Network } from "lucide-react";
import {
  findPageByTitle, pageLinks, stripHtml, timeAgo, wordCount, type Page,
} from "./model";
import { useStore } from "./store-convex";

const NODE_COLORS = ["#e26d5c", "#8898f9", "#a695ef", "#ffad69", "#ffb86f", "#86c9aa", "#77c0ff", "#f6b6cc", "#c693ed", "#90c5fd"];

export function RightPanel({ page, open }: { page: Page | null; open: boolean }) {
  const { state, openPage, openByTitle } = useStore();
  const [graphHover, setGraphHover] = useState<string | null>(null);

  const graph = useMemo(() => {
    const live = state.pages.filter((p) => !p.trashed);
    // Keep the current page in the graph even when it falls beyond the first
    // 14 live pages, so there is always a centre node.
    let nodes = live.slice(0, 14);
    const current = page ? live.find((p) => p.id === page.id) : undefined;
    if (current && !nodes.some((n) => n.id === current.id)) {
      nodes = [...nodes.slice(0, 13), current];
    }
    const edges: [number, number][] = [];
    const seenEdges = new Set<string>();
    const pushEdge = (a: number, b: number) => {
      const k = `${Math.min(a, b)}-${Math.max(a, b)}`;
      if (!seenEdges.has(k)) { seenEdges.add(k); edges.push([a, b]); }
    };
    nodes.forEach((p, i) => {
      pageLinks(p).forEach((t) => {
        const j = nodes.findIndex((n) => n.title.toLowerCase() === t.toLowerCase());
        if (j >= 0 && j !== i) pushEdge(i, j);
      });
      // also link children to parents
      if (p.parentId) {
        const j = nodes.findIndex((n) => n.id === p.parentId);
        if (j >= 0) pushEdge(j, i);
      }
    });
    const W = 240, H = 150;
    const center = nodes.findIndex((n) => n.id === page?.id);
    const pos = nodes.map((_, i) => {
      if (i === center) return { x: W / 2, y: H / 2 };
      const ring = nodes.length > 8 && i >= 8 ? 1 : 0;
      const total = nodes.length - 1;
      const idx = center >= 0 ? (i > center ? i - 1 : i) : i;
      const angle = (idx / Math.max(total, 1)) * Math.PI * 2 - Math.PI / 2;
      const r = ring === 0 ? 52 : 66;
      return { x: W / 2 + Math.cos(angle) * r * 1.45, y: H / 2 + Math.sin(angle) * r * 0.72 };
    });
    return { nodes, edges, pos, center };
  }, [state.pages, page?.id]);

  const backlinks: Page[] = useMemo(() => {
    if (!page?.title) return [];
    return state.pages.filter((p) =>
      !p.trashed && p.id !== page.id && pageLinks(p).some((t) => t.toLowerCase() === page.title.toLowerCase()),
    );
  }, [state.pages, page?.id, page?.title]);

  const linksOut: { title: string; page?: Page }[] = useMemo(() => {
    if (!page) return [];
    const seen = new Set<string>();
    const out: { title: string; page?: Page }[] = [];
    for (const t of pageLinks(page)) {
      const k = t.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ title: t, page: findPageByTitle(state.pages, t) });
    }
    return out;
  }, [state.pages, page]);

  const outline = useMemo(() => {
    if (!page || page.kind === "database") return [];
    return page.blocks
      .filter((b) => ["h1", "h2", "h3"].includes(b.type) && stripHtml(b.html))
      .map((b) => ({ id: b.id, type: b.type, text: stripHtml(b.html) }));
  }, [page]);

  if (!page) return null;

  const scrollToBlock = (id: string) => {
    const el = document.querySelector<HTMLElement>(`[data-block-id="${id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    const ed = el?.querySelector<HTMLElement>(".block-editable");
    ed?.focus();
  };

  const W = 240, H = 150;

  return (
    <aside className={`rightpanel ${open ? "" : "closed"}`} aria-label="Page details" inert={!open}>
      <div className="rp-scroll">
        <section className="rp-section">
          <h3 className="rp-title"><Network size={15} /> Connections</h3>
          {graph.nodes.length <= 1 ? (
            <p className="rp-empty">Link pages with <span className="kbd">[[</span> and a name to grow your map.</p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="graph-svg" role="img" aria-label="Graph of connected pages">
              {graph.edges.map(([a, b], i) => (
                <line key={i} x1={graph.pos[a]!.x} y1={graph.pos[a]!.y} x2={graph.pos[b]!.x} y2={graph.pos[b]!.y}
                  stroke={a === graph.center || b === graph.center ? "var(--q-accent)" : "var(--line-2)"}
                  strokeWidth={a === graph.center || b === graph.center ? 1.6 : 1.1}
                  opacity={a === graph.center || b === graph.center ? 0.75 : 0.8} />
              ))}
              {graph.nodes.map((n, i) => (
                <g key={n.id} className="graph-node" onClick={() => openPage(n.id)}
                  onMouseEnter={() => setGraphHover(n.id)} onMouseLeave={() => setGraphHover(null)}
                  role="button" aria-label={`Open ${n.title || "Untitled"}`} tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter") openPage(n.id); }}>
                  <circle cx={graph.pos[i]!.x} cy={graph.pos[i]!.y} r={i === graph.center ? 11 : 8 + (i % 3)}
                    fill={i === graph.center ? "#5274fc" : NODE_COLORS[i % NODE_COLORS.length]}
                    stroke={graphHover === n.id ? "var(--ink)" : "var(--surface)"} strokeWidth={graphHover === n.id ? 2 : 1.5} />
                  {(graphHover === n.id || i === graph.center) && (
                    <text x={graph.pos[i]!.x} y={graph.pos[i]!.y - 16} textAnchor="middle" fontSize="9.5" fill="var(--ink-2)" fontWeight={600}>
                      {(n.title || "Untitled").slice(0, 18)}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          )}
          {graphHover && (
            <p style={{ fontSize: 12, color: "var(--ink-3)", margin: "4px 0 0", textAlign: "center" }}>
              {graph.nodes.find((n) => n.id === graphHover)?.title || "Untitled"} — click to open
            </p>
          )}
        </section>

        <section className="rp-section">
          <h3 className="rp-title"><Link2 size={15} /> Linked from here <span className="grow" /><span style={{ color: "var(--ink-3)", fontWeight: 500 }}>{linksOut.length}</span></h3>
          {linksOut.length === 0 ? (
            <p className="rp-empty">No links yet. Type <span className="kbd">[[Page name]]</span> in the note to connect it.</p>
          ) : linksOut.map((l, i) => (
            <button key={i} type="button" className="rp-link" onClick={() => openByTitle(l.title)}>
              <span className="pic" aria-hidden="true">{l.page?.icon || "📄"}</span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.title}</span>
              {!l.page && <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--ink-3)" }}>new</span>}
            </button>
          ))}
        </section>

        <section className="rp-section">
          <h3 className="rp-title"><FileText size={15} /> Linked back <span className="grow" /><span style={{ color: "var(--ink-3)", fontWeight: 500 }}>{backlinks.length}</span></h3>
          {backlinks.length === 0 ? (
            <p className="rp-empty">Nothing links here yet. Mention <b>[[{(page.title || "this page").slice(0, 24)}]]</b> in another note.</p>
          ) : backlinks.map((p) => (
            <button key={p.id} type="button" className="rp-link" onClick={() => openPage(p.id)}>
              <span className="pic" aria-hidden="true">{p.icon || "📄"}</span>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title || "Untitled"}</span>
            </button>
          ))}
        </section>

        {outline.length > 0 && (
          <section className="rp-section">
            <h3 className="rp-title"><ListTree size={15} /> On this page</h3>
            {outline.map((o) => (
              <button key={o.id} type="button" className={`outline-item ${o.type}`} onClick={() => scrollToBlock(o.id)}>{o.text}</button>
            ))}
          </section>
        )}

        <section className="rp-section">
          <h3 className="rp-title">Properties</h3>
          <div className="prop-row"><span className="k">Created</span><span className="v">{new Date(page.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span></div>
          <div className="prop-row"><span className="k">Edited</span><span className="v">{timeAgo(page.updatedAt)}</span></div>
          {page.kind !== "database" && <div className="prop-row"><span className="k">Words</span><span className="v">{wordCount(page)}</span></div>}
          <div className="prop-row"><span className="k">Type</span><span className="v">{page.kind === "database" ? "Database" : "Page"}</span></div>
          <div className="prop-row"><span className="k">Tags</span><span className="v">{page.tags.length ? page.tags.map((t) => `#${t}`).join(" ") : "—"}</span></div>
        </section>
      </div>
    </aside>
  );
}
