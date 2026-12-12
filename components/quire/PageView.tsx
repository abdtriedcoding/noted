'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Smile, Tag, Upload, X } from "lucide-react";
import CoverImageModal from "@/components/modals/image-upload-modal";
import { useEdgeStore } from "@/lib/edgestore";
import { type Id } from "@/convex/_generated/dataModel";
import dynamic from "next/dynamic";
import { Theme } from "emoji-picker-react";
import { useTheme } from "next-themes";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), { ssr: false });
import { COVERS, PAGE_ICONS, timeAgo, wordCount, type Page } from "./model";
import { useStore } from "./store-convex";
import { BlockEditor } from "./Editor";
import { DatabaseView } from "./DatabaseView";

function useAutosize(ref: React.RefObject<HTMLTextAreaElement | null>, value: string) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [ref, value]);
}

export function PageView({ page }: { page: Page }) {
  const { updatePage, workspaceId, toast, state } = useStore();
  const { edgestore } = useEdgeStore();
  const { resolvedTheme } = useTheme();

  // Deleting a previously uploaded cover must also delete the EdgeStore
  // blob — unless a duplicate/imported sibling still references the URL.
  const deleteCoverBlobIfUnshared = async () => {
    const prior = page.cover;
    if (!prior?.startsWith("http")) return;
    const shared = state.pages.some((p) => p.id !== page.id && p.cover === prior);
    if (shared) return;
    try {
      await edgestore.publicFiles.delete({ url: prior });
    } catch {
      toast("Couldn't delete the old cover file");
    }
  };
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const [iconOpen, setIconOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [showHeadTools, setShowHeadTools] = useState(false);
  // Local title draft: `page.title` only changes when the Convex echo lands
  // (600ms debounce + roundtrip), so a fully controlled textarea snaps back
  // to the stale server value mid-typing and eats characters. Hold the user's
  // text locally, sync from props only while the title is not focused, and
  // reset on page switch (props persist across pages in the same slot).
  const [titleDraft, setTitleDraft] = useState(page.title);
  const draftPageId = useRef(page.id);
  if (draftPageId.current !== page.id) {
    draftPageId.current = page.id;
    setTitleDraft(page.title);
  }
  useEffect(() => {
    if (document.activeElement !== titleRef.current) setTitleDraft(page.title);
  }, [page.title]);
  useAutosize(titleRef, titleDraft);

  const isDb = page.kind === "database";
  const words = wordCount(page);

  const addTag = (raw?: string) => {
    // Split on commas so pasted "a,b" and a trailing "tag," add clean tags;
    // read the input's current value (not possibly-stale state) from the event.
    const tokens = (raw ?? tagDraft)
      .split(",")
      .map((t) => t.trim().replace(/^#/, "").trim().toLowerCase())
      .filter(Boolean);
    if (!tokens.length) return;
    const next = [...page.tags];
    for (const t of tokens) if (!next.includes(t)) next.push(t);
    if (next.length !== page.tags.length) updatePage(page.id, { tags: next });
    setTagDraft("");
  };

  const toggleIcon = () => { setCoverOpen(false); setIconOpen((v) => !v); };
  const toggleCover = () => { setIconOpen(false); setCoverOpen((v) => !v); };

  useEffect(() => {
    if (!iconOpen && !coverOpen) return;
    const close = () => { setIconOpen(false); setCoverOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      // Let toggle buttons handle their own clicks, and clicks inside a picker.
      if (t.closest("[data-picker-toggle]")) return;
      if (t.closest('[aria-label="Choose page icon"], [aria-label="Choose cover"]')) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [iconOpen, coverOpen]);

  return (
    <div className={`page-doc ${isDb ? "wide" : ""} ${page.cover ? "has-cover" : ""}`} key={page.id}>
      {page.cover &&
        (page.cover.startsWith("http") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="cover-img" src={page.cover} alt="" />
        ) : (
          <div className="cover" style={{ background: COVERS[page.cover] ?? COVERS.paper }} aria-hidden="true" />
        ))}

      <div className="page-head" style={page.cover && page.icon ? { marginTop: -92 } : undefined} onMouseEnter={() => setShowHeadTools(true)} onMouseLeave={() => setShowHeadTools(false)}>
        <div className="head-tools" style={{ display: "flex", flexWrap: "wrap", gap: 6, minHeight: 30, marginBottom: 2, position: "relative", opacity: showHeadTools || !page.icon || !page.cover ? 1 : 0, transition: "opacity 140ms ease" }}>
          {(!page.icon || showHeadTools) && (
            <button type="button" data-picker-toggle="icon" className="btn-quiet btn btn-sm" onClick={toggleIcon} style={{ padding: "4px 10px", ...(page.cover && page.icon ? { background: "rgba(255,255,255,0.85)", boxShadow: "0 1px 4px rgba(0,0,0,0.18)" } : {}) }}>
              <Smile size={14} /> {page.icon ? "Change icon" : "Add icon"}
            </button>
          )}
          {(!page.cover || showHeadTools) && (
            <button type="button" data-picker-toggle="cover" className="btn-quiet btn btn-sm" onClick={toggleCover} style={{ padding: "4px 10px", ...(page.cover && page.icon ? { background: "rgba(255,255,255,0.85)", boxShadow: "0 1px 4px rgba(0,0,0,0.18)" } : {}) }}>
              <ImageIcon size={14} /> {page.cover ? "Change cover" : "Add cover"}
            </button>
          )}
          {showHeadTools && (
            <CoverImageModal
              id={page.id as Id<"documents">}
              workspaceId={workspaceId}
              imgUrl={page.cover?.startsWith("http") ? page.cover : undefined}
            >
              <button type="button" className="btn-quiet btn btn-sm" style={{ padding: "4px 10px", ...(page.cover && page.icon ? { background: "rgba(255,255,255,0.85)", boxShadow: "0 1px 4px rgba(0,0,0,0.18)" } : {}) }}>
                <Upload size={14} /> {page.cover?.startsWith("http") ? "Replace cover image" : "Upload cover"}
              </button>
            </CoverImageModal>
          )}
          {iconOpen && (
            <div className="popover" style={{ left: 0, top: "100%", marginTop: 2, minWidth: 0, padding: 4 }} role="menu" aria-label="Choose page icon">
              <div className="icon-grid">
                {PAGE_ICONS.map((ic) => (
                  <button key={ic} type="button" onClick={() => { updatePage(page.id, { icon: ic }); setIconOpen(false); titleRef.current?.focus(); }} aria-label={`Icon ${ic}`}>{ic}</button>
                ))}
              </div>
              <div style={{ borderTop: "1px solid var(--line)", marginTop: 4, paddingTop: 4 }}>
                <EmojiPicker
                  onEmojiClick={(emojiData: { emoji: string }) => { updatePage(page.id, { icon: emojiData.emoji }); setIconOpen(false); }}
                  theme={resolvedTheme === "dark" ? Theme.DARK : Theme.LIGHT}
                  height={300}
                  width={288}
                  searchPlaceholder="Search emoji…"
                />
              </div>
              <button type="button" className="menu-item" style={{ fontSize: 13 }} onClick={() => { updatePage(page.id, { icon: "" }); setIconOpen(false); }}><X size={13} /> Remove icon</button>
            </div>
          )}
          {coverOpen && (
            <div className="popover" style={{ left: 130, top: "100%", marginTop: 2, minWidth: 0, padding: 4 }} role="menu" aria-label="Choose cover">
              <div className="cover-grid">
                <button type="button" className={`none ${!page.cover ? "sel" : ""}`} onClick={() => { void deleteCoverBlobIfUnshared().then(() => updatePage(page.id, { cover: null })); setCoverOpen(false); }}>None</button>
                {Object.entries(COVERS).map(([key, css]) => (
                  <button key={key} type="button" className={page.cover === key ? "sel" : ""} style={{ background: css }} aria-label={`${key} cover`} onClick={() => { void deleteCoverBlobIfUnshared().then(() => updatePage(page.id, { cover: key })); setCoverOpen(false); }} />
                ))}
              </div>
            </div>
          )}
        </div>

        {page.icon && (
          <button
            type="button" data-picker-toggle="icon" className={`page-icon-btn ${page.cover ? "" : "small"}`}
            onClick={toggleIcon}
            aria-label="Change page icon" title="Change icon"
          >{page.icon}</button>
        )}

        <textarea
          ref={titleRef}
          className="title-input"
          value={titleDraft}
          rows={1}
          placeholder="Untitled"
          aria-label="Page title"
          onChange={(e) => { setTitleDraft(e.target.value); updatePage(page.id, { title: e.target.value }); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const first = document.querySelector<HTMLElement>(".block-editable");
              if (!first) return; // database pages have no blocks to focus
              first.focus();
              const sel = window.getSelection();
              const r = document.createRange();
              r.selectNodeContents(first);
              r.collapse(false);
              sel?.removeAllRanges();
              sel?.addRange(r);
            }
          }}
        />

        <div className="page-meta-row">
          {page.tags.map((t) => (
            <span key={t} className="chip">
              #{t}
              <button type="button" aria-label={`Remove tag ${t}`} onClick={() => updatePage(page.id, { tags: page.tags.filter((x) => x !== t) })}>
                <X size={12} />
              </button>
            </span>
          ))}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--ink-3)" }}>
            <Tag size={13} />
            <input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(e.currentTarget.value); } }}
              onBlur={(e) => addTag(e.currentTarget.value)}
              placeholder="Add a tag + Enter"
              aria-label="Add tag"
              style={{ border: "none", background: "none", fontSize: 12.5, width: 120, color: "var(--ink)" }}
            />
          </span>
          <span style={{ flex: 1 }} />
          <span className="meta-txt">Edited {timeAgo(page.updatedAt)}</span>
          {!isDb && <span className="meta-txt">· {words} word{words === 1 ? "" : "s"}</span>}
        </div>
      </div>

      {isDb ? <DatabaseView page={page} /> : <BlockEditor page={page} />}
    </div>
  );
}
