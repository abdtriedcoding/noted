'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Check, GripVertical, LayoutGrid, Plus, Search, Table2, Trash2, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { type Id } from "@/convex/_generated/dataModel";
import {
  uid, type ColType, type Column, type DbRow, type Page,
} from "./model";
import { useStore } from "./store-convex";

const PILL_CLS = ["pill-0", "pill-1", "pill-2", "pill-3", "pill-4", "pill-5"];
const pillCls = (value: string, options: string[]) => {
  const i = options.indexOf(value);
  return PILL_CLS[(i < 0 ? 0 : i) % PILL_CLS.length];
};

const COL_TYPES: { type: ColType; label: string }[] = [
  { type: "text", label: "Text" },
  { type: "select", label: "Select" },
  { type: "multi", label: "Multi-select" },
  { type: "number", label: "Number" },
  { type: "date", label: "Date" },
  { type: "checkbox", label: "Checkbox" },
];

interface DbLocal {
  pageId: string;
  columns: Column[];
  rows: DbRow[];
  dbView: "table" | "board";
}

const sameDb = (a: DbLocal, b: { columns: Column[]; rows: DbRow[]; dbView: "table" | "board" }) =>
  JSON.stringify({ columns: a.columns, rows: a.rows, dbView: a.dbView }) ===
  JSON.stringify({ columns: b.columns, rows: b.rows, dbView: b.dbView });

export function DatabaseView({ page }: { page: Page }) {
  const { toast, workspaceId, updatePage } = useStore();
  const updateDocument = useMutation(api.documents.updateDocument);
  const [query, setQuery] = useState("");
  const [colMenu, setColMenu] = useState<string | null>(null);
  const [dragRow, setDragRow] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  /* Local optimistic copy of the database. The Convex-backed `page` prop only
     refreshes after a debounced write round-trips, so edits made through the
     prop alone revert in the DOM and rapid edits across cells overwrite each
     other (every handler closing over the same stale rows/columns). Keeping
     the latest snapshot in a ref lets every handler compose on current data,
     and every save writes the complete {columns, rows, dbView} payload in one
     serialized mutation — no partial patches rebuilt from a stale snapshot,
     and nothing sitting in a 600ms debounce queue to lose on a fast reload. */
  const dbRef = useRef<DbLocal>({
    pageId: page.id,
    columns: page.columns ?? [],
    rows: page.rows ?? [],
    dbView: page.dbView ?? "table",
  });
  const [db, setDb] = useState<DbLocal>(dbRef.current);
  const dirtyRef = useRef(false);
  const sendRef = useRef<{ pageId: string; payload: string } | null>(null);
  const inFlightRef = useRef(false);

  function pump() {
    if (inFlightRef.current || !sendRef.current) return;
    const item = sendRef.current;
    sendRef.current = null;
    inFlightRef.current = true;
    updateDocument({ id: item.pageId as Id<"documents">, workspaceId, kind: "database", blocksData: item.payload })
      /* Empty patch: queues nothing, but stamps the store's saved-at time so
         the top bar flips from "Saving…" to "Saved" for these direct writes. */
      .then(() => { inFlightRef.current = false; updatePage(item.pageId, {}); pump(); })
      .catch(() => { inFlightRef.current = false; toast("Couldn't save database changes"); pump(); });
  }
  const pumpRef = useRef(pump);
  pumpRef.current = pump;

  const persist = (next: DbLocal) => {
    sendRef.current = {
      pageId: next.pageId,
      payload: JSON.stringify({ columns: next.columns, rows: next.rows, dbView: next.dbView }),
    };
    pumpRef.current();
  };

  const commit = (patch: Partial<Omit<DbLocal, "pageId">>) => {
    const base = dbRef.current;
    const next: DbLocal = {
      pageId: page.id,
      columns: patch.columns ?? base.columns,
      rows: patch.rows ?? base.rows,
      dbView: patch.dbView ?? base.dbView,
    };
    dbRef.current = next;
    setDb(next);
    dirtyRef.current = true;
    persist(next);
  };

  /* Adopt prop changes only when we have no unsaved local edits (or the prop
     is exactly our echo). Stale echoes arriving while a newer edit is in
     flight must not clobber what the user just typed. */
  useEffect(() => {
    const incoming = {
      columns: page.columns ?? [],
      rows: page.rows ?? [],
      dbView: page.dbView ?? "table",
    };
    const cur = dbRef.current;
    if (cur.pageId !== page.id) {
      const next: DbLocal = { pageId: page.id, ...incoming };
      dbRef.current = next;
      setDb(next);
      dirtyRef.current = false;
      setQuery("");
      setColMenu(null);
      return;
    }
    if (sameDb(cur, incoming)) { dirtyRef.current = false; return; }
    if (!dirtyRef.current) {
      const next: DbLocal = { pageId: page.id, ...incoming };
      dbRef.current = next;
      setDb(next);
    }
  }, [page.id, page.columns, page.rows, page.dbView]);

  /* Best-effort flush of a queued snapshot when the page is going away. */
  useEffect(() => {
    const onHide = () => { if (sendRef.current && !inFlightRef.current) pumpRef.current(); };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  /* Close the column menu on Escape or a click outside it. */
  useEffect(() => {
    if (!colMenu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setColMenu(null); };
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".dropdown") && !t.closest(".col-menu-btn")) setColMenu(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [colMenu]);

  const columns = db.columns;
  const rows = db.rows;
  const view = db.dbView;

  const titleCol = columns[0];
  /* Board groups by a Select column only. Falling back to columns[1] silently
     grouped cards by whatever the second column happened to be (a date, a
     checkbox…) instead of showing the "add a Select column" notice. */
  const statusCol = columns.find((c) => c.type === "select") as Column | undefined;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    const cellText = (v: string | boolean | undefined) =>
      typeof v === "boolean" ? (v ? "true" : "") : String(v ?? "");
    return rows.filter((r) =>
      columns.some((c) => cellText(r.cells[c.id]).toLowerCase().includes(q)),
    );
  }, [rows, columns, query]);

  const setCell = (rowId: string, colId: string, value: string | boolean) => {
    const base = dbRef.current;
    commit({ rows: base.rows.map((r) => (r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r)) });
  };

  const addRow = (preset?: Record<string, string | boolean>) => {
    const base = dbRef.current;
    const row: DbRow = { id: uid(), cells: { ...(preset ?? {}) } };
    commit({ rows: [...base.rows, row] });
    return row;
  };

  const deleteRow = (rowId: string) => {
    const base = dbRef.current;
    commit({ rows: base.rows.filter((r) => r.id !== rowId) });
  };

  const addColumn = (type: ColType) => {
    const base = dbRef.current;
    const taken = new Set(base.columns.map((c) => c.name.toLowerCase()));
    const baseLabel = COL_TYPES.find((t) => t.type === type)!.label;
    let name = baseLabel;
    let n = 2;
    while (taken.has(name.toLowerCase())) { name = `${baseLabel} ${n}`; n += 1; }
    const col: Column = { id: uid(), name, type, ...(type === "select" || type === "multi" ? { options: ["Option 1", "Option 2"] } : {}) };
    commit({ columns: [...base.columns, col] });
    setColMenu(null);
    toast(`Added “${name}” column`);
  };

  const deleteColumn = (colId: string) => {
    const base = dbRef.current;
    if (base.columns.length <= 1) { toast("A database needs at least one column"); setColMenu(null); return; }
    /* Columns and rows change in ONE commit so the saved payload can never
       pair new columns with stale rows (or vice versa). */
    commit({
      columns: base.columns.filter((c) => c.id !== colId),
      rows: base.rows.map((r) => {
        const cells = { ...r.cells };
        delete cells[colId];
        return { ...r, cells };
      }),
    });
    setColMenu(null);
  };

  /* ----- board grouping ----- */
  const boardGroups = useMemo(() => {
    if (!statusCol) return [];
    const opts = statusCol.options?.length ? statusCol.options : [""];
    const groups = opts.map((o) => ({ label: o, rows: filtered.filter((r) => String(r.cells[statusCol.id] ?? "") === o) }));
    const seen = new Set<string>();
    for (const r of filtered) {
      const v = String(r.cells[statusCol.id] ?? "");
      if (!opts.includes(v) && !seen.has(v)) {
        seen.add(v);
        groups.push({ label: v === "" ? "—" : v, rows: filtered.filter((x) => String(x.cells[statusCol.id] ?? "") === v) });
      }
    }
    return groups;
  }, [filtered, statusCol]);

  const moveRowTo = (rowId: string, label: string) => {
    if (!statusCol) return;
    setCell(rowId, statusCol.id, label === "—" ? "" : label);
  };

  const renderCell = (row: DbRow, col: Column, isTitle: boolean) => {
    const val = row.cells[col.id];
    if (col.type === "checkbox") {
      return (
        <button type="button" className={`cell-check ${val ? "on" : ""}`} onClick={() => setCell(row.id, col.id, !val)} aria-label="Toggle" aria-pressed={!!val}>
          {val ? <Check size={13} strokeWidth={3.5} /> : null}
        </button>
      );
    }
    if (col.type === "select") {
      const opts = col.options ?? [];
      return (
        <span className="cell-pill">
          {val ? (
            <select
              className={`cell-select pill ${pillCls(String(val), opts)}`}
              value={String(val)}
              onChange={(e) => setCell(row.id, col.id, e.target.value)}
              aria-label={`${col.name} for ${String(row.cells[titleCol?.id ?? ""] ?? "row")}`}
            >
              <option value="">—</option>
              {opts.map((o) => <option key={o} value={o}>{o}</option>)}
              {!opts.includes(String(val)) && <option value={String(val)}>{String(val)}</option>}
            </select>
          ) : (
            <select
              className="cell-select"
              value=""
              onChange={(e) => e.target.value && setCell(row.id, col.id, e.target.value)}
              aria-label={`Set ${col.name}`}
            >
              <option value="">+ Set</option>
              {opts.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          )}
        </span>
      );
    }
    if (col.type === "multi") {
      return (
        <span style={{ display: "flex", gap: 4, flexWrap: "wrap", padding: "6px 10px", alignItems: "center" }}>
          {String(val ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((s, i) => (
            <span key={i} className={`pill ${pillCls(s, col.options ?? [])}`}>{s}</span>
          ))}
          <input
            className="cell-input"
            style={{ minWidth: 70, padding: "4px 6px", fontSize: 13 }}
            placeholder="+ tag"
            defaultValue=""
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (!v) return;
              const base = dbRef.current;
              const curRow = base.rows.find((r) => r.id === row.id);
              const cur = String(curRow?.cells[col.id] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
              if (!cur.includes(v)) {
                commit({ rows: base.rows.map((r) => (r.id === row.id ? { ...r, cells: { ...r.cells, [col.id]: [...cur, v].join(", ") } } : r)) });
              }
              e.target.value = "";
            }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            aria-label={`Add ${col.name}`}
          />
        </span>
      );
    }
    return (
      <input
        className={`cell-input ${isTitle ? "title-cell" : ""}`}
        type={col.type === "date" ? "date" : col.type === "number" ? "number" : "text"}
        value={String(val ?? "")}
        placeholder={isTitle ? "Untitled row" : ""}
        onChange={(e) => setCell(row.id, col.id, e.target.value)}
        aria-label={`${col.name} cell`}
      />
    );
  };

  if (columns.length === 0) {
    return (
      <div className="db-empty">
        This database has no columns yet.
        <div style={{ marginTop: 14 }}><button className="btn btn-accent btn-sm" onClick={() => addColumn("text")}><Plus size={14} /> Add a column</button></div>
      </div>
    );
  }

  return (
    <div className="db-wrap">
      <div className="db-toolbar">
        <div className="view-seg" role="tablist" aria-label="Database view">
          <button type="button" className={view === "table" ? "on" : ""} onClick={() => commit({ dbView: "table" })} aria-pressed={view === "table"}>
            <Table2 size={14} /> Table
          </button>
          <button type="button" className={view === "board" ? "on" : ""} onClick={() => commit({ dbView: "board" })} aria-pressed={view === "board"}>
            <LayoutGrid size={14} /> Board
          </button>
        </div>
        <span className="db-search">
          <Search size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter rows…" aria-label="Filter rows" />
          {query && <button type="button" className="icon-btn" style={{ width: 20, height: 20 }} onClick={() => setQuery("")} aria-label="Clear search"><X size={13} /></button>}
        </span>
        {view === "board" && statusCol && (
          <span className="chip">Grouped by {statusCol.name}</span>
        )}
        <span style={{ flex: 1 }} />
        <span className="chip">{filtered.length} row{filtered.length === 1 ? "" : "s"}</span>
      </div>

      {view === "table" ? (
        <div style={{ border: "1px solid var(--line)", borderRadius: "var(--r-md)", background: "var(--surface)" }}>
          <div className="db-table-wrap" style={{ border: "none", borderRadius: 0 }}>
            <table className="db">
              <thead>
                <tr>
                  {columns.map((col, ci) => (
                    <th key={col.id}>
                      {col.name}
                      <button
                        type="button"
                        className="icon-btn col-menu-btn"
                        style={{ width: 20, height: 20 }}
                        aria-label={`${col.name} column options`}
                        aria-expanded={colMenu === col.id}
                        onClick={() => setColMenu(colMenu === col.id ? null : col.id)}
                        onFocus={(e) => { e.currentTarget.style.opacity = "1"; }}
                        onBlur={(e) => { e.currentTarget.style.opacity = ""; }}
                      >
                        <GripVertical size={13} />
                      </button>
                      {colMenu === col.id && (
                        <div
                          className="dropdown"
                          style={ci >= columns.length - 2 ? { top: "110%", right: 0 } : { top: "110%", left: 0 }}
                          role="menu"
                        >
                          <div className="menu-head">{col.name} · {COL_TYPES.find((t) => t.type === col.type)?.label}</div>
                          <button type="button" className="menu-item danger" onClick={() => deleteColumn(col.id)}><Trash2 size={14} /> Delete column</button>
                        </div>
                      )}
                    </th>
                  ))}
                  <th style={{ width: 44 }} aria-label="Row actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    {columns.map((col, i) => (
                      <td key={col.id}>{renderCell(row, col, i === 0)}</td>
                    ))}
                    <td>
                      <button
                        type="button"
                        className="icon-btn danger row-del"
                        onClick={() => deleteRow(row.id)}
                        aria-label="Delete row"
                        onFocus={(e) => { e.currentTarget.style.opacity = "1"; }}
                        onBlur={(e) => { e.currentTarget.style.opacity = ""; }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="db-empty">No rows match “{query}”.<br /><button className="btn btn-quiet btn-sm" style={{ marginTop: 10 }} onClick={() => { setQuery(""); }}>Clear filter</button></div>}
          </div>
          <button type="button" className="add-row-btn" onClick={() => addRow()}><Plus size={15} /> New row</button>
          <div style={{ borderTop: "1px solid var(--line)", padding: "10px 14px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, color: "var(--ink-3)", fontWeight: 600 }}>Add column:</span>
            {COL_TYPES.map((t) => (
              <button key={t.type} type="button" className="chip" onClick={() => addColumn(t.type)}><Plus size={12} /> {t.label}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="board">
          {boardGroups.map((g) => (
            <div
              key={g.label}
              className={`board-col ${dragOverCol === g.label ? "drag-over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOverCol(g.label); }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={(e) => { e.preventDefault(); if (dragRow) moveRowTo(dragRow, g.label); setDragRow(null); setDragOverCol(null); }}
            >
              <div className="board-col-head">
                {g.label && statusCol ? <span className={`pill ${pillCls(g.label, statusCol.options ?? [])}`}>{g.label}</span> : <span style={{ color: "var(--ink-3)" }}>No status</span>}
                <span className="count">{g.rows.length}</span>
              </div>
              {g.rows.map((row) => {
                const title = String(row.cells[titleCol?.id ?? ""] ?? "") || "Untitled";
                const extras = columns.slice(1).filter((c) => c.id !== statusCol?.id).map((c) => ({ col: c, val: row.cells[c.id] })).filter((x) => x.val !== "" && x.val !== undefined && x.val !== false);
                return (
                  <div
                    key={row.id}
                    className="board-card"
                    draggable
                    onDragStart={() => setDragRow(row.id)}
                    onDragEnd={() => { setDragRow(null); setDragOverCol(null); }}
                  >
                    <div className="bt" style={{ overflowWrap: "anywhere" }}>{title}</div>
                    <div className="bmeta">
                      {extras.map(({ col, val }) => (
                        <span key={col.id} className="chip" style={{ fontSize: 11.5 }}>{col.type === "checkbox" ? `${col.name}: yes` : `${col.name}: ${String(val)}`}</span>
                      ))}
                    </div>
                  </div>
                );
              })}
              <button type="button" className="board-add" onClick={() => { const preset: Record<string, string | boolean> = {}; if (statusCol && g.label !== "—") preset[statusCol.id] = g.label; addRow(preset); }}>
                <Plus size={13} style={{ verticalAlign: "-2px" }} /> Add card
              </button>
            </div>
          ))}
          {boardGroups.length === 0 && <div className="db-empty">Add a Select column to use Board view.</div>}
        </div>
      )}
    </div>
  );
}
