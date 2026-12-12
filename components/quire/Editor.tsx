'use client'
/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold, Check, ChevronRight, Code2, Copy, GripVertical, Italic, Link2, Plus, Strikethrough, Trash2, Type, Underline,
} from "lucide-react";
import {
  BLOCK_MENU, b, stripHtml, uid, type Block, type BlockType, type Page,
} from "./model";
import { useStore } from "./store-convex";

/* ---------- html helpers ---------- */

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function renderBlockHtml(html: string) {
  return html.replace(/\[\[([^\]]+)\]\]/g, (_m, t: string) =>
    `<span class="wiki" contenteditable="false" data-title="${escAttr(t.trim())}">${t.trim().replace(/</g, "&lt;")}</span>`,
  );
}

function serialize(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".wiki").forEach((s) => {
    const t = s.getAttribute("data-title") || s.textContent || "";
    s.replaceWith(document.createTextNode(`[[${t}]]`));
  });
  return clone.innerHTML;
}

function textLength(el: HTMLElement) {
  return el.innerText.replace(/\n/g, "").length;
}

function caretOffset(el: HTMLElement): number {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return textLength(el);
  const range = sel.getRangeAt(0);
  if (!el.contains(range.startContainer)) return textLength(el);
  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  return pre.toString().replace(/\n/g, "").length;
}

function setCaret(el: HTMLElement, offset: number | "start" | "end") {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const target = offset === "end" ? Infinity : offset === "start" ? 0 : offset;
  let remaining = target === Infinity ? Number.MAX_SAFE_INTEGER : target;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  let placed = false;
  let prevNode: Node | null = null;
  let prevLen = 0;
  const place = (nd: Node, off: number) => {
    const r = document.createRange();
    r.setStart(nd, off);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    placed = true;
  };
  while ((node = walker.nextNode())) {
    const len = node.textContent?.length ?? 0;
    const inWiki = !!(node.parentElement?.closest(".wiki"));
    /* never land on a chip boundary inside contenteditable=false — typing there is swallowed */
    if (remaining === 0 && inWiki && prevNode) { place(prevNode, prevLen); break; }
    if (remaining < len || (remaining === len && !inWiki)) { place(node, Math.min(remaining, len)); break; }
    if (!inWiki) { prevNode = node; prevLen = len; }
    remaining -= len;
  }
  if (!placed && prevNode && target !== Infinity) {
    /* finite offset past the end (e.g. arrow-key crossing into a shorter block):
       clamp to the end of the last text node — a selectNodeContents collapse puts
       the caret on the element itself, which reports a 0x0 rect and breaks
       ArrowUp/Down line detection in the caller */
    place(prevNode, prevLen);
  }
  if (!placed) {
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

/* turn plain typed [[Title]] text nodes into wiki chips in place, preserving caret */
function linkifyTypedWiki(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const matches: { start: number; end: number }[] = [];
  let charPos = 0;
  let caretChar = -1;
  let n: Node | null;
  const caretNode = sel.getRangeAt(0).startContainer;
  const caretNodeOffset = sel.getRangeAt(0).startOffset;
  while ((n = walker.nextNode())) {
    const text = n.textContent ?? "";
    if (n === caretNode) caretChar = charPos + Math.min(caretNodeOffset, text.length);
    if (!(n.parentElement?.closest(".wiki"))) {
      for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
        const start = charPos + (m.index ?? 0);
        matches.push({ start, end: start + m[0].length });
      }
    }
    charPos += text.length;
  }
  if (matches.length === 0 || caretChar < 0) return;
  let removed = 0;
  for (const mt of matches) {
    if (caretChar >= mt.end) removed += 4;
    else if (caretChar > mt.start) removed += caretChar <= mt.start + 2 ? caretChar - mt.start : caretChar <= mt.end - 2 ? 2 : 2 + (caretChar - (mt.end - 2));
  }
  el.innerHTML = renderBlockHtml(serialize(el));
  setCaret(el, Math.max(0, caretChar - removed));
}

const PLACEHOLDERS: Record<BlockType, string> = {
  text: "Type '/' for blocks, or just start writing…",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  bullet: "List item",
  numbered: "List item",
  todo: "To-do",
  quote: "Empty quote",
  callout: "Type your callout…",
  code: "Write code…",
  divider: "",
  image: "",
  youtube: "",
};

const TURN_ICONS: Record<BlockType, string> = {
  text: "T", h1: "H1", h2: "H2", h3: "H3", bullet: "•", numbered: "1.",
  todo: "☑", quote: "❝", callout: "💡", code: "</>", divider: "—", image: "🖼", youtube: "▶",
};

export function youtubeIdFromUrl(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/watch\?v=|youtu\.be\/)([\w-]{6,})/);
  return m?.[1] ?? null;
}

const TEXT_COLORS = ["#9333EA", "#E00000", "#EAB308", "#2563EB", "#008A00", "#FFA500", "#BA4081", "#A8A29E"];
const HIGHLIGHT_COLORS = ["#e9d5ff", "#fecaca", "#fef08a", "#bfdbfe", "#bbf7d0", "#fed7aa", "#fbcfe8", "#e7e5e4"];

/* ---------- main editor ---------- */

interface SlashState { blockId: string; query: string; index: number }
interface MenuState { blockId: string; x: number; y: number }
interface SelBar { x: number; y: number; blockId: string }

export function BlockEditor({ page }: { page: Page }) {
  const { updateBlocks, openByTitle, toast } = useStore();
  const [blocks, setBlocks] = useState<Block[]>(page.blocks);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [selBar, setSelBar] = useState<SelBar | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const syncNonce = useRef(new Map<string, number>());
  const pendingFocus = useRef<{ id: string; offset: number | "start" | "end" } | null>(null);
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  /* last blocks array handed to the store — lets the prop-sync effect below tell
     our own debounced-save echo (identical to what we sent) from external data */
  const sentRef = useRef(JSON.stringify(page.blocks));
  const pageIdRef = useRef(page.id);
  const [linkPop, setLinkPop] = useState<{ x: number; y: number; url: string; existing: boolean } | null>(null);
  const [colorPop, setColorPop] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingInsertAfter = useRef<string | null>(null);
  const historyRef = useRef<{ undo: Block[][]; redo: Block[][]; lastPush: number }>({ undo: [], redo: [], lastPush: 0 });

  const pushHistory = useCallback(() => {
    const now = Date.now();
    const h = historyRef.current;
    if (now - h.lastPush < 900) return;
    h.lastPush = now;
    h.undo.push(JSON.parse(JSON.stringify(blocksRef.current)) as Block[]);
    if (h.undo.length > 60) h.undo.shift();
    h.redo = [];
  }, []);

  const restoreSnapshot = useCallback((snap: Block[]) => {
    sentRef.current = JSON.stringify(snap);
    for (const blk of snap) bumpSync(blk.id);
    setBlocks(snap);
    updateBlocks(page.id, snap);
    const editable = [...snap].reverse().find((x) => x.type !== "divider" && x.type !== "image" && x.type !== "youtube");
    if (editable) focusBlock(editable.id, "end");
  }, [page.id, updateBlocks]);

  const undo = useCallback(() => {
    const h = historyRef.current;
    const prev = h.undo.pop();
    if (!prev) return;
    h.redo.push(JSON.parse(JSON.stringify(blocksRef.current)) as Block[]);
    restoreSnapshot(prev);
  }, [restoreSnapshot]);

  const redo = useCallback(() => {
    const h = historyRef.current;
    const next = h.redo.pop();
    if (!next) return;
    h.undo.push(JSON.parse(JSON.stringify(blocksRef.current)) as Block[]);
    restoreSnapshot(next);
  }, [restoreSnapshot]);

  const commit = useCallback((next: Block[]) => {
    pushHistory();
    sentRef.current = JSON.stringify(next);
    setBlocks(next);
    updateBlocks(page.id, next);
  }, [page.id, updateBlocks, pushHistory]);

  const bumpSync = (id: string) => syncNonce.current.set(id, (syncNonce.current.get(id) ?? 0) + 1);

  /* Sync local blocks from the Convex-backed page prop when it changes externally.
     Without this, saves flushed while the user was on another page (or in another
     tab) never appear in the mounted editor — local state was seeded once from the
     initial prop — and the next local save (built from stale blocksRef) overwrites
     the newer server version. Own echoes are suppressed via sentRef. */
  useEffect(() => {
    const serialized = JSON.stringify(page.blocks);
    if (page.id !== pageIdRef.current) {
      pageIdRef.current = page.id;
      sentRef.current = serialized;
      syncNonce.current = new Map(page.blocks.map((x) => [x.id, (syncNonce.current.get(x.id) ?? 0) + 1]));
      setSlash(null);
      setMenu(null);
      setSelBar(null);
      setBlocks(page.blocks);
      return;
    }
    if (serialized === sentRef.current) return; // our own save echoing back
    if (serialized === JSON.stringify(blocksRef.current)) { sentRef.current = serialized; return; }
    const prevById = new Map(blocksRef.current.map((x) => [x.id, x]));
    for (const nb of page.blocks) {
      const prev = prevById.get(nb.id);
      if (!prev || prev.html !== nb.html || prev.type !== nb.type || prev.checked !== nb.checked) bumpSync(nb.id);
    }
    sentRef.current = serialized;
    setBlocks(page.blocks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.blocks, page.id]);

  /* apply pending focus after render */
  useEffect(() => {
    const pf = pendingFocus.current;
    if (!pf) return;
    const el = els.current.get(pf.id);
    if (!el) return; // not mounted yet — the rAF fallback in focusBlock gets one shot
    pendingFocus.current = null;
    setCaret(el, pf.offset);
  }, [blocks]);

  const focusBlock = (id: string, offset: number | "start" | "end") => {
    const token = { id, offset };
    pendingFocus.current = token;
    requestAnimationFrame(() => {
      /* Only place the caret if the post-render effect hasn't already consumed this
         request (token identity). Re-applying unconditionally yanks the caret back
         to the requested offset ~1 frame later — after fast typing has already
         inserted characters there — corrupting word order and later Enter splits. */
      if (pendingFocus.current !== token) return;
      pendingFocus.current = null;
      const el = els.current.get(id);
      if (el) setCaret(el, offset);
    });
  };

  const saveFromDom = useCallback((id: string) => {
    const el = els.current.get(id);
    if (!el) return;
    pushHistory();
    const html = serialize(el);
    const next = blocksRef.current.map((x) => (x.id === id ? { ...x, html } : x));
    sentRef.current = JSON.stringify(next);
    setBlocks(next);
    updateBlocks(page.id, next);
  }, [page.id, updateBlocks, pushHistory]);

  /* close block menu with Escape */
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  /* selection toolbar */
  useEffect(() => {
    const onSel = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) { setSelBar(null); return; }
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const el = (node.nodeType === 1 ? (node as HTMLElement) : node.parentElement)?.closest<HTMLElement>("[data-block-id]");
      if (!el || !document.querySelector(".blocks")?.contains(el)) { setSelBar(null); return; }
      const rect = range.getBoundingClientRect();
      if (rect.width === 0) { setSelBar(null); return; }
      setSelBar({ x: rect.left + rect.width / 2, y: rect.top - 10, blockId: el.dataset.blockId! });
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, []);

  const applyFormat = (kind: "bold" | "italic" | "underline" | "strike" | "code" | "link") => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (kind === "bold") document.execCommand("bold");
    else if (kind === "italic") document.execCommand("italic");
    else if (kind === "underline") document.execCommand("underline");
    else if (kind === "strike") document.execCommand("strikeThrough");
    else if (kind === "code") {
      const range = sel.getRangeAt(0);
      const code = document.createElement("code");
      try {
        code.appendChild(range.extractContents());
        range.insertNode(code);
        sel.removeAllRanges();
        const r = document.createRange();
        r.selectNodeContents(code);
        sel.addRange(r);
      } catch { /* ignore */ }
    } else if (kind === "link") {
      const anchor = sel.anchorNode?.parentElement?.closest("a");
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setLinkPop({
        x: Math.max(8, Math.min(rect.left, window.innerWidth - 308)),
        y: rect.bottom + 8,
        url: anchor?.getAttribute("href") ?? "",
        existing: !!anchor,
      });
      setColorPop(false);
      return;
    }
    if (selBar) saveFromDom(selBar.blockId);
  };

  const submitLink = () => {
    if (!linkPop) return;
    const raw = linkPop.url.trim();
    if (raw) {
      let url = raw;
      try {
        new URL(url);
      } catch {
        if (url.includes(".") && !url.includes(" ")) url = `https://${url}`;
        else {
          toast("Please enter a valid URL");
          return;
        }
      }
      document.execCommand("createLink", false, url);
    }
    setLinkPop(null);
    if (selBar) saveFromDom(selBar.blockId);
  };

  const unlinkSelection = () => {
    document.execCommand("unlink");
    setLinkPop(null);
    if (selBar) saveFromDom(selBar.blockId);
  };

  const applyColor = (kind: "text" | "highlight", value: string | null) => {
    document.execCommand("styleWithCSS", false, "true");
    if (kind === "text") {
      if (value) document.execCommand("foreColor", false, value);
      else document.execCommand("foreColor", false, "inherit");
    } else {
      document.execCommand("hiliteColor", false, value ?? "transparent");
    }
    setColorPop(false);
    if (selBar) saveFromDom(selBar.blockId);
  };

  /* ----- image upload (reuses the legacy /api/upload Vercel Blob route) ----- */

  const insertBlocksAfter = useCallback((afterId: string | null, news: Block[], focusLast = true) => {
    const cur = blocksRef.current;
    const idx = afterId ? cur.findIndex((x) => x.id === afterId) : cur.length - 1;
    const next = [...cur];
    next.splice(idx + 1, 0, ...news);
    for (const nb of news) bumpSync(nb.id);
    commit(next);
    if (focusLast && news.length) focusBlock(news[news.length - 1]!.id, "start");
  }, [commit]);

  const uploadImageFile = useCallback(async (file: File, afterId: string | null) => {
    if (!file.type.includes("image/")) {
      toast("That file isn't an image");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast("Image is larger than 20MB");
      return;
    }
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "content-type": file.type || "application/octet-stream",
          "x-vercel-filename": file.name || "image.png",
        },
        body: file,
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = (await res.json()) as { url: string };
      const imgBlock: Block = { ...b("image", ""), src: blob.url, alt: file.name };
      insertBlocksAfter(afterId, [imgBlock, b("text", "")]);
    } catch {
      toast("Couldn't upload that image");
    }
  }, [insertBlocksAfter, toast]);

  const openImagePicker = useCallback((afterId: string | null) => {
    pendingInsertAfter.current = afterId;
    fileInputRef.current?.click();
  }, []);

  const handleSlashPick = useCallback((blk: Block, type: BlockType) => {
    const el = els.current.get(blk.id);
    const text = el?.innerText ?? "";
    const rest = text.startsWith("/") ? text.slice(1 + (slash?.blockId === blk.id ? slash.query.length : 0)) : "";
    setSlash(null);
    const stripToRest = () => {
      if (!el) return;
      const html = rest.replace(/</g, "&lt;");
      const next = blocksRef.current.map((x) => (x.id === blk.id ? { ...x, html } : x));
      bumpSync(blk.id);
      commit(next);
    };
    if (type === "image") {
      stripToRest();
      openImagePicker(blk.id);
      return;
    }
    if (type === "youtube") {
      const url = window.prompt("Please enter Youtube Video Link");
      if (url == null) return;
      if (!youtubeIdFromUrl(url)) {
        toast("Please enter a correct Youtube Video Link");
        return;
      }
      const cur = blocksRef.current;
      const idx = cur.findIndex((x) => x.id === blk.id);
      const textBlock = b("text", "");
      const next = cur.map((x) => (x.id === blk.id ? { ...x, type: "youtube" as BlockType, html: "", src: url, checked: undefined } : x));
      next.splice(idx + 1, 0, textBlock);
      bumpSync(blk.id);
      bumpSync(textBlock.id);
      commit(next);
      focusBlock(textBlock.id, "start");
      return;
    }
    if (rest && el && !el.querySelector("b,i,u,s,code,a,span")) {
      const next = blocksRef.current.map((x) =>
        x.id === blk.id ? { ...x, type, html: rest.replace(/</g, "&lt;") } : x,
      );
      bumpSync(blk.id);
      commit(next);
      focusBlock(blk.id, "end");
    } else {
      turnInto(blk.id, type, true);
    }
  }, [commit, openImagePicker, slash, toast]);

  /* ----- structural ops ----- */

  const insertAfter = useCallback((afterId: string | null, block: Block) => {
    const cur = blocksRef.current;
    const idx = afterId ? cur.findIndex((x) => x.id === afterId) : cur.length - 1;
    const next = [...cur];
    next.splice(idx + 1, 0, block);
    commit(next);
    focusBlock(block.id, "start");
    return block;
  }, [commit]);

  const turnInto = useCallback((id: string, type: BlockType, clearText = false) => {
    const cur = blocksRef.current;
    const next = cur.map((x) => {
      if (x.id !== id) return x;
      const el = els.current.get(id);
      const html = clearText ? "" : el ? serialize(el) : x.html;
      return { ...x, type, html, ...(type === "todo" ? { checked: x.checked ?? false } : {}) };
    });
    bumpSync(id);
    commit(next);
    setSlash(null);
    focusBlock(id, "end");
  }, [commit]);

  const deleteBlock = useCallback((id: string) => {
    const cur = blocksRef.current;
    if (cur.length <= 1 && cur[0]) {
      const next = [{ ...cur[0], html: "", type: "text" as BlockType }];
      bumpSync(id);
      commit(next);
      focusBlock(id, "start");
      return;
    }
    const idx = cur.findIndex((x) => x.id === id);
    let focusTarget: Block | undefined;
    for (let j = idx - 1; j >= 0 && !focusTarget; j--) { const b = cur[j]; if (b && b.type !== "divider" && b.type !== "image" && b.type !== "youtube") focusTarget = b; }
    for (let j = idx + 1; j < cur.length && !focusTarget; j++) { const b = cur[j]; if (b && b.type !== "divider" && b.type !== "image" && b.type !== "youtube") focusTarget = b; }
    commit(cur.filter((x) => x.id !== id));
    if (focusTarget) focusBlock(focusTarget.id, "end");
  }, [commit]);

  const duplicateBlock = useCallback((id: string) => {
    const cur = blocksRef.current;
    const src = cur.find((x) => x.id === id);
    if (!src) return;
    const el = els.current.get(id);
    const copy: Block = { ...src, id: uid(), html: el ? serialize(el) : src.html };
    const idx = cur.findIndex((x) => x.id === id);
    const next = [...cur];
    next.splice(idx + 1, 0, copy);
    bumpSync(copy.id);
    commit(next);
    focusBlock(copy.id, "end");
  }, [commit]);

  /* ----- keyboard ----- */

  const MD_RULES: { re: RegExp; type: BlockType }[] = [
    { re: /^#{1,3}\s+/, type: "text" },
    { re: /^[-*]\s+/, type: "bullet" },
    { re: /^1\.\s+/, type: "numbered" },
    { re: /^\[\]\s+/, type: "todo" },
    { re: /^>\s+/, type: "quote" },
  ];

  const tryMarkdown = (blk: Block, el: HTMLElement): boolean => {
    if (blk.type === "code" || blk.type === "quote" || blk.type === "divider") return false;
    const text = el.innerText;
    // ``` → code block; --- / *** / ___ → divider + fresh text block
    if (text.startsWith("```")) {
      const rest = text.slice(3).replace(/^[a-zA-Z0-9_-]+\s/, "");
      const next = blocksRef.current.map((x) => (x.id === blk.id ? { ...x, type: "code" as BlockType, html: rest.replace(/</g, "&lt;"), checked: undefined } : x));
      bumpSync(blk.id);
      commit(next);
      focusBlock(blk.id, "end");
      return true;
    }
    if (/^(---|\*\*\*|___)\s*$/.test(text.trim())) {
      turnInto(blk.id, "divider", true);
      insertAfter(blk.id, b("text", ""));
      return true;
    }
    // headings work from text and list blocks alike
    const h = text.match(/^(#{1,3})\s+(?=\S)/) || text.match(/^(#{1,3})\s$/);
    if (h) {
      const type = ((h[1] ?? "").length === 1 ? "h1" : (h[1] ?? "").length === 2 ? "h2" : "h3") as BlockType;
      const rest = text.slice(h[0].length);
      const next = blocksRef.current.map((x) => x.id === blk.id ? { ...x, type, html: rest.replace(/</g, "&lt;"), checked: undefined } : x);
      bumpSync(blk.id);
      commit(next);
      focusBlock(blk.id, "end");
      return true;
    }
    for (const rule of MD_RULES) {
      if (rule.type === "text") continue;
      if (rule.re.test(text) && caretOffset(el) >= 2) {
        const rest = text.replace(rule.re, "");
        const next = blocksRef.current.map((x) => x.id === blk.id ? { ...x, type: rule.type, html: rest.replace(/</g, "&lt;"), ...(rule.type === "todo" ? { checked: false } : {}) } : x);
        bumpSync(blk.id);
        commit(next);
        focusBlock(blk.id, "end");
        return true;
      }
    }
    return false;
  };

  const splitBlock = (blk: Block, el: HTMLElement) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const after = document.createRange();
    after.selectNodeContents(el);
    // start from caret
    try { after.setStart(range.startContainer, range.startOffset); } catch { return; }
    let afterHtml = "";
    try {
      const frag = after.extractContents();
      const tmp = document.createElement("div");
      tmp.appendChild(frag);
      afterHtml = serialize(tmp);
    } catch { /* fallback below */ }
    const beforeHtml = serialize(el);
    const beforeText = stripHtml(beforeHtml);
    const afterText = stripHtml(afterHtml);
    if (!afterHtml && textLength(el) === 0 && blk.type !== "text" && blk.type !== "code") {
      // empty heading/list + Enter → become text
      turnInto(blk.id, "text", true);
      return;
    }
    const newType: BlockType =
      blk.type === "h1" || blk.type === "h2" || blk.type === "h3" ? "text" :
      blk.type === "divider" ? "text" : blk.type;
    const newBlock: Block = {
      id: uid(), type: newType,
      html: afterHtml,
      ...(newType === "todo" ? { checked: false } : {}),
    };
    if (!afterText && beforeText && (blk.type === "bullet" || blk.type === "numbered" || blk.type === "todo")) {
      // pressing Enter at end of a list item… but empty-after means caret at end.
      // Notion ends the list when the current item is empty — handled above via length check.
    }
    const cur = blocksRef.current;
    const idx = cur.findIndex((x) => x.id === blk.id);
    const next = cur.map((x) => (x.id === blk.id ? { ...x, html: beforeHtml } : x));
    next.splice(idx + 1, 0, newBlock);
    bumpSync(blk.id);
    bumpSync(newBlock.id);
    commit(next);
    focusBlock(newBlock.id, "start");
  };

  const mergeWithPrev = (blk: Block, el: HTMLElement) => {
    if (textLength(el) === 0 && blk.type !== "text") {
      turnInto(blk.id, "text", true);
      return;
    }
    const cur = blocksRef.current;
    const idx = cur.findIndex((x) => x.id === blk.id);
    if (idx <= 0) return;
    const prev = cur[idx - 1];
    if (!prev) return;
    const curHtml = serialize(el);
    if (prev.type === "divider" || prev.type === "image" || prev.type === "youtube") {
      // a divider holds no text — merging into it would swallow this block.
      // Turn the divider itself into the merged text block instead.
      const next = cur
        .map((x) => (x.id === prev.id ? { ...x, type: "text" as BlockType, html: curHtml, checked: undefined } : x))
        .filter((x) => x.id !== blk.id);
      bumpSync(prev.id);
      commit(next);
      focusBlock(prev.id, 0);
      return;
    }
    const prevEl = els.current.get(prev.id);
    const prevHtml = prevEl ? serialize(prevEl) : prev.html;
    let caretAt = stripHtml(prevHtml).length;
    if (prevEl) {
      // rendered length (no trim, entities count once) — matches setCaret's walk
      caretAt = 0;
      const w = document.createTreeWalker(prevEl, NodeFilter.SHOW_TEXT);
      let tn: Node | null;
      while ((tn = w.nextNode())) caretAt += tn.textContent?.length ?? 0;
    }
    const next = cur
      .map((x) => (x.id === prev.id ? { ...x, html: prevHtml + curHtml } : x))
      .filter((x) => x.id !== blk.id);
    bumpSync(prev.id);
    commit(next);
    focusBlock(prev.id, Math.min(caretAt, 99999));
  };

  const slashFiltered = useMemo(() => {
    if (!slash) return [];
    const q = slash.query.toLowerCase();
    return BLOCK_MENU.filter((m) => m.label.toLowerCase().includes(q) || m.keywords.includes(q));
  }, [slash]);

  const handleKeyDown = (blk: Block, e: React.KeyboardEvent<HTMLElement>) => {
    const el = e.currentTarget;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === "z" && e.shiftKey) || e.key.toLowerCase() === "y")) {
      e.preventDefault();
      redo();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateBlock(blk.id);
      return;
    }

    if (slash && slash.blockId === blk.id) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSlash({ ...slash, index: slashFiltered.length ? Math.min(slash.index + 1, slashFiltered.length - 1) : 0 }); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSlash({ ...slash, index: Math.max(slash.index - 1, 0) }); return; }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const pick = slashFiltered[slash.index] ?? slashFiltered[0];
        if (pick) handleSlashPick(blk, pick.type);
        return;
      }
      if (e.key === "Escape") { setSlash(null); return; }
    }

    if (e.key === "Enter") {
      if (blk.type === "code") return; // allow newline
      if (e.shiftKey) return; // soft break via browser
      e.preventDefault();
      splitBlock(blk, el);
      return;
    }

    if (e.key === "Backspace") {
      if (caretOffset(el) === 0) {
        e.preventDefault();
        mergeWithPrev(blk, el);
      }
      return;
    }

    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
      const rects = el.getClientRects();
      if (rects.length === 0) return;
      const caretRect = sel.getRangeAt(0).getBoundingClientRect();
      // per-line rects come from a Range — the element itself has a single rect
      const lineRange = document.createRange();
      lineRange.selectNodeContents(el);
      const lineRects = lineRange.getClientRects();
      const firstTop = lineRects.length ? lineRects[0]!.top : rects[0]!.top;
      const lastTop = lineRects.length ? lineRects[lineRects.length - 1]!.top : rects[rects.length - 1]!.top;
      let isFirst = caretRect.top <= firstTop + 4;
      let isLast = caretRect.top >= lastTop - 4;
      if (caretRect.height === 0) {
        /* caret on the contentEditable element itself (selectNodeContents collapse)
           reports a 0x0 rect at top:0 in Chrome — fall back to block start/end */
        const offNow = caretOffset(el);
        if (offNow === 0) { isFirst = true; isLast = lineRects.length <= 1; }
        else if (offNow >= textLength(el)) { isLast = true; isFirst = lineRects.length <= 1; }
      }
      const cur = blocksRef.current;
      const idx = cur.findIndex((x) => x.id === blk.id);
      const off = caretOffset(el);
      if (e.key === "ArrowUp" && isFirst) {
        for (let j = idx - 1; j >= 0; j--) {
          const b = cur[j];
          if (b && b.type !== "divider" && b.type !== "image" && b.type !== "youtube") { e.preventDefault(); focusBlock(b.id, Math.min(off, 99999)); break; }
        }
      }
      if (e.key === "ArrowDown" && isLast) {
        for (let j = idx + 1; j < cur.length; j++) {
          const b = cur[j];
          if (b && b.type !== "divider" && b.type !== "image" && b.type !== "youtube") { e.preventDefault(); focusBlock(b.id, Math.min(off, 99999)); break; }
        }
      }
      return;
    }

    if (e.key === "Tab") {
      // keep focus in editor flow; move to next/prev editable block (skip dividers,
      // which have no editable element — targeting one would strand focus)
      e.preventDefault();
      const cur = blocksRef.current;
      const idx = cur.findIndex((x) => x.id === blk.id);
      const dir = e.shiftKey ? -1 : 1;
      for (let j = idx + dir; j >= 0 && j < cur.length; j += dir) {
        const t = cur[j];
        if (t && t.type !== "divider" && t.type !== "image" && t.type !== "youtube") { focusBlock(t.id, "end"); break; }
      }
    }
  };

  const handleInput = (blk: Block, el: HTMLElement) => {
    /* the user is typing in this block — any still-pending programmatic caret
       placement for it is stale and must not yank the caret mid-word */
    if (pendingFocus.current?.id === blk.id) pendingFocus.current = null;
    // clean empty <br>
    if (stripHtml(serialize(el)) === "" && el.querySelector("br") && !el.textContent?.trim()) {
      const off = caretOffset(el);
      el.innerHTML = "";
      setCaret(el, off);
    }
    if (tryMarkdown(blk, el)) return;

    const text = el.innerText.replace(/\n$/, "");
    if (blk.type !== "code" && text.startsWith("/") && caretOffset(el) >= 1) {
      const q = text.slice(1);
      if (!q.includes("\n") && !q.includes(" ")) {
        setSlash({ blockId: blk.id, query: q, index: 0 });
      } else setSlash(null);
    } else if (slash?.blockId === blk.id) {
      setSlash(null);
    }
    saveFromDom(blk.id);
    linkifyTypedWiki(el);
  };

  /* numbered indices */
  const numberedNums = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const blk of blocks) {
      if (blk.type === "numbered") { n += 1; map.set(blk.id, n); } else n = 0;
    }
    return map;
  }, [blocks]);

  const onContainerClick = (e: React.MouseEvent) => {
    const wiki = (e.target as HTMLElement).closest<HTMLElement>(".wiki");
    if (wiki?.dataset.title) openByTitle(wiki.dataset.title);
  };

  const onDropBlock = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const cur = [...blocksRef.current];
    const from = cur.findIndex((x) => x.id === dragId);
    const to = cur.findIndex((x) => x.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = cur.splice(from, 1);
    if (!moved) return;
    cur.splice(to, 0, moved);
    commit(cur);
    setDragId(null);
    setDragOverId(null);
  };

  const handleRowDrop = (e: React.DragEvent, targetId: string) => {
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length && !dragId) {
      const img = files.find((f) => f.type.includes("image/"));
      if (img) {
        void uploadImageFile(img, targetId);
        return;
      }
    }
    onDropBlock(targetId);
  };

  const sanitizePasteHtml = (html: string): string => {
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const allowed = new Set(["B", "STRONG", "I", "EM", "U", "S", "CODE", "A", "BR", "MARK", "SPAN"]);
    const all = Array.from(tmp.querySelectorAll("*")).reverse();
    for (const el of all) {
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE") {
        el.remove();
        continue;
      }
      if (!allowed.has(el.tagName)) {
        el.replaceWith(...Array.from(el.childNodes));
        continue;
      }
      if (el.tagName === "A") {
        const href = el.getAttribute("href") ?? "";
        if (!/^https?:\/\//i.test(href)) el.removeAttribute("href");
        for (const attr of Array.from(el.attributes)) if (attr.name !== "href") el.removeAttribute(attr.name);
      } else if (el.tagName === "SPAN" || el.tagName === "MARK") {
        const style = el.getAttribute("style") ?? "";
        const keep = style
          .split(";")
          .map((s) => s.trim())
          .filter((s) => /^(color|background(-color)?)\s*:/i.test(s))
          .join(";");
        if (keep) el.setAttribute("style", keep);
        else el.removeAttribute("style");
        for (const attr of Array.from(el.attributes)) if (attr.name !== "style") el.removeAttribute(attr.name);
      } else {
        for (const attr of Array.from(el.attributes)) el.removeAttribute(attr.name);
      }
    }
    return tmp.innerHTML;
  };

  const onEditorPaste = (e: React.ClipboardEvent) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    const anchor = (document.activeElement as HTMLElement | null)?.closest?.("[data-block-id]") as HTMLElement | null;
    const blockId = anchor?.dataset.blockId ?? null;
    if (files.length) {
      const img = files.find((f) => f.type.includes("image/"));
      if (img) {
        e.preventDefault();
        void uploadImageFile(img, blockId);
      }
      return;
    }
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\n") && blockId && youtubeIdFromUrl(text.trim())) {
      e.preventDefault();
      const ytBlock: Block = { ...b("youtube", ""), src: text.trim() };
      const cur = blocksRef.current.find((x) => x.id === blockId);
      if (cur && stripHtml(cur.html) === "") {
        const next = blocksRef.current.map((x) =>
          x.id === blockId ? { ...x, type: "youtube" as BlockType, html: "", src: text.trim(), checked: undefined } : x,
        );
        bumpSync(blockId);
        commit(next);
      } else {
        insertBlocksAfter(blockId, [ytBlock, b("text", "")]);
      }
      return;
    }
    if (text.includes("\n") && blockId) {
      e.preventDefault();
      const lines = text.split("\n");
      const news = lines.map((l) => b("text", l.replace(/</g, "&lt;")));
      const cur = blocksRef.current.find((x) => x.id === blockId);
      if (cur && stripHtml(cur.html) === "") {
        const first = news[0]!;
        const rest = news.slice(1);
        const next = blocksRef.current.map((x) =>
          x.id === blockId ? { ...x, type: "text" as BlockType, html: first.html } : x,
        );
        const idx = next.findIndex((x) => x.id === blockId);
        next.splice(idx + 1, 0, ...rest);
        bumpSync(blockId);
        for (const nb of rest) bumpSync(nb.id);
        commit(next);
        focusBlock(rest.length ? rest[rest.length - 1]!.id : blockId, "end");
      } else {
        insertBlocksAfter(blockId, news);
      }
      return;
    }
    const html = e.clipboardData.getData("text/html");
    if (html && blockId) {
      e.preventDefault();
      document.execCommand("insertHTML", false, sanitizePasteHtml(html));
      saveFromDom(blockId);
    }
  };

  return (
    <div className="blocks" onClick={onContainerClick} onPaste={onEditorPaste}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="Upload image"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void uploadImageFile(f, pendingInsertAfter.current);
        }}
      />
      {blocks.map((blk) => (
        <BlockRow
          key={blk.id}
          blk={blk}
          num={numberedNums.get(blk.id)}
          syncNonce={syncNonce.current.get(blk.id) ?? 0}
          registerRef={(el) => { if (el) els.current.set(blk.id, el); else els.current.delete(blk.id); }}
          slashOpen={slash?.blockId === blk.id}
          slashItems={slash?.blockId === blk.id ? slashFiltered : []}
          slashIndex={slash?.blockId === blk.id ? slash.index : 0}
          onSlashPick={(t) => handleSlashPick(blk, t)}
          onKeyDown={(e) => handleKeyDown(blk, e)}
          onInput={(el) => handleInput(blk, el)}
          onToggleCheck={() => {
            const next = blocksRef.current.map((x) => x.id === blk.id ? { ...x, checked: !x.checked } : x);
            commit(next);
          }}
          onOpenMenu={(e) => {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            setMenu({ blockId: blk.id, x: rect.left, y: rect.bottom + 6 });
          }}
          onAddBelow={() => insertAfter(blk.id, b("text", ""))}
          isDragOver={dragOverId === blk.id && dragId !== blk.id && dragId !== null}
          onDragStart={() => setDragId(blk.id)}
          onDragEnter={() => setDragOverId(blk.id)}
          onDragEnd={() => { setDragId(null); setDragOverId(null); }}
          onDrop={(e) => handleRowDrop(e, blk.id)}
        />
      ))}

      <div className="add-block-hint">
        <button type="button" onClick={() => insertAfter(blocks.length ? blocks[blocks.length - 1]!.id : null, b("text", ""))}>
          <Plus size={15} /> Click to add a block — or press <span className="kbd">Enter</span> above
        </button>
      </div>

      {menu && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 75 }} onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
          <div className="dropdown" style={{ position: "fixed", left: Math.min(menu.x, window.innerWidth - 250), top: Math.min(menu.y, window.innerHeight - 380) }} role="menu">
            <div className="menu-head">Turn into</div>
            <div style={{ maxHeight: 240, overflowY: "auto" }}>
              {BLOCK_MENU.map((m) => (
                <button key={m.type} className="menu-item" onClick={() => {
                  const bid = menu.blockId;
                  setMenu(null);
                  if (m.type === "image") {
                    turnInto(bid, "text", true);
                    openImagePicker(bid);
                  } else if (m.type === "youtube") {
                    const url = window.prompt("Please enter Youtube Video Link");
                    if (url && youtubeIdFromUrl(url)) {
                      const cur = blocksRef.current;
                      const idx = cur.findIndex((x) => x.id === bid);
                      const textBlock = b("text", "");
                      const next = cur.map((x) => (x.id === bid ? { ...x, type: "youtube" as BlockType, html: "", src: url, checked: undefined } : x));
                      next.splice(idx + 1, 0, textBlock);
                      bumpSync(bid);
                      bumpSync(textBlock.id);
                      commit(next);
                      focusBlock(textBlock.id, "start");
                    } else if (url != null) {
                      toast("Please enter a correct Youtube Video Link");
                    }
                  } else {
                    turnInto(bid, m.type);
                  }
                }}>
                  <span className="mic">{TURN_ICONS[m.type]}</span>
                  <span><span className="mlabel">{m.label}</span></span>
                  {blocks.find((x) => x.id === menu.blockId)?.type === m.type && <Check size={15} style={{ marginLeft: "auto", color: "var(--q-accent)" }} />}
                </button>
              ))}
            </div>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => { duplicateBlock(menu.blockId); setMenu(null); }}><Copy size={15} /> Duplicate block <span className="kbd" style={{ marginLeft: "auto" }}>Ctrl D</span></button>
            <button className="menu-item danger" onClick={() => { deleteBlock(menu.blockId); setMenu(null); }}><Trash2 size={15} /> Delete block</button>
          </div>
        </>
      )}

      {selBar && (
        <div className="sel-toolbar" style={{ left: selBar.x, top: selBar.y, transform: "translate(-50%, -100%)" }} onMouseDown={(e) => e.preventDefault()}>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("bold"); }} aria-label="Bold"><Bold size={14} /></button>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("italic"); }} aria-label="Italic"><Italic size={14} /></button>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("underline"); }} aria-label="Underline"><Underline size={14} /></button>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("strike"); }} aria-label="Strikethrough"><Strikethrough size={14} /></button>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("code"); }} aria-label="Inline code"><Code2 size={14} /></button>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); applyFormat("link"); }} aria-label="Add link"><Link2 size={14} /> Link</button>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); setColorPop((v) => !v); setLinkPop(null); }}
            aria-label="Text and highlight color"
            style={{ fontFamily: "var(--serif)", fontWeight: 700, borderBottom: "2px solid #E00000" }}
          >
            A
          </button>
        </div>
      )}

      {linkPop && (
        <div className="dropdown" style={{ position: "fixed", left: linkPop.x, top: linkPop.y, zIndex: 95, padding: 10, minWidth: 280 }} role="dialog" aria-label="Edit link">
          <input
            autoFocus
            value={linkPop.url}
            onChange={(e) => setLinkPop({ ...linkPop, url: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitLink(); } if (e.key === "Escape") setLinkPop(null); }}
            placeholder="https://example.com"
            aria-label="Link URL"
            style={{ width: "100%", padding: "8px 10px", fontSize: 14, border: "1px solid var(--line-2)", borderRadius: 8, background: "var(--paper)", color: "var(--ink)", marginBottom: 8 }}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-accent btn-sm" onClick={submitLink}>Apply link</button>
            {linkPop.existing && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={unlinkSelection}>
                <Trash2 size={13} /> Remove link
              </button>
            )}
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setLinkPop(null)}>Cancel</button>
          </div>
        </div>
      )}

      {colorPop && selBar && (
        <div className="dropdown" style={{ position: "fixed", left: Math.max(8, Math.min(selBar.x - 84, window.innerWidth - 190)), top: Math.max(8, selBar.y - 118), zIndex: 95, padding: "8px 10px" }} role="dialog" aria-label="Text color">
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-3)", marginBottom: 6 }}>Text color</div>
          <div className="color-pop" style={{ padding: 0 }}>
            <button type="button" className="color-swatch" style={{ background: "var(--surface)", color: "var(--ink)", fontSize: 11, fontWeight: 700 }} aria-label="Default text color" onMouseDown={(e) => { e.preventDefault(); applyColor("text", null); }}>A</button>
            {TEXT_COLORS.map((c) => (
              <button key={c} type="button" className="color-swatch" style={{ background: c }} aria-label={`Text color ${c}`} onMouseDown={(e) => { e.preventDefault(); applyColor("text", c); }} />
            ))}
          </div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--ink-3)", margin: "8px 0 6px" }}>Highlight</div>
          <div className="color-pop" style={{ padding: 0 }}>
            <button type="button" className="color-swatch" style={{ background: "var(--surface)", color: "var(--ink)", fontSize: 11, fontWeight: 700 }} aria-label="No highlight" onMouseDown={(e) => { e.preventDefault(); applyColor("highlight", null); }}>A</button>
            {HIGHLIGHT_COLORS.map((c) => (
              <button key={c} type="button" className="color-swatch" style={{ background: c }} aria-label={`Highlight ${c}`} onMouseDown={(e) => { e.preventDefault(); applyColor("highlight", c); }} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- one block row (uncontrolled editable) ---------- */

interface RowProps {
  blk: Block;
  num?: number;
  syncNonce: number;
  registerRef: (el: HTMLElement | null) => void;
  slashOpen: boolean;
  slashItems: typeof BLOCK_MENU;
  slashIndex: number;
  onSlashPick: (t: BlockType) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  onInput: (el: HTMLElement) => void;
  onToggleCheck: () => void;
  onOpenMenu: (e: React.MouseEvent) => void;
  onAddBelow: () => void;
  isDragOver: boolean;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onDrop: (e: React.DragEvent) => void;
}

function BlockRow(p: RowProps) {
  const { blk } = p;
  const appliedNonce = useRef(-1);
  const elRef = useRef<HTMLElement | null>(null);
  /* callback ref: (un)registers whenever the editable div mounts/unmounts,
     including when the row switches to/from the divider branch */
  const setEl = (el: HTMLDivElement | null) => { elRef.current = el; p.registerRef(el); };

  /* set DOM html on mount and whenever syncNonce bumps (external edits) */
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    if (appliedNonce.current !== p.syncNonce) {
      appliedNonce.current = p.syncNonce;
      const html = renderBlockHtml(blk.html);
      const current = serialize(el);
      if (current !== blk.html) {
        el.innerHTML = html;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.syncNonce, blk.html]);

  if (blk.type === "image" || blk.type === "youtube") {
    const ytId = blk.type === "youtube" && blk.src ? youtubeIdFromUrl(blk.src) : null;
    return (
      <div className={`block-row b-${blk.type}`} data-block-id={blk.id}
        onDragOver={(e) => { e.preventDefault(); p.onDragEnter(); }} onDrop={(e) => { e.preventDefault(); p.onDrop(e); }}>
        <div className="block-gutter">
          <button type="button" className="gutter-btn" aria-label="Add block below" onClick={p.onAddBelow}><Plus size={14} /></button>
          <button type="button" className="gutter-btn" aria-label="Block options" draggable onDragStart={p.onDragStart} onDragEnd={p.onDragEnd} onClick={p.onOpenMenu}><GripVertical size={14} /></button>
        </div>
        <div className="block-body" style={{ flex: 1 }}>
          {blk.type === "image" ? (
            blk.src ? (
              <figure className="block-image" style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={blk.src} alt={blk.alt ?? ""} />
              </figure>
            ) : (
              <div className="block-editable" style={{ color: "var(--ink-3)" }}>Image unavailable</div>
            )
          ) : ytId ? (
            <div className="block-youtube">
              <div className="yt-wrap">
                <iframe
                  src={`https://www.youtube.com/embed/${ytId}`}
                  title="YouTube video"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          ) : (
            <div className="block-editable" style={{ color: "var(--ink-3)" }}>Invalid YouTube link</div>
          )}
        </div>
      </div>
    );
  }

  if (blk.type === "divider") {
    return (
      <div className={`block-row b-divider`} data-block-id={blk.id}
        onDragOver={(e) => { e.preventDefault(); p.onDragEnter(); }} onDrop={(e) => { e.preventDefault(); p.onDrop(e); }}>
        <div className="block-gutter">
          <button type="button" className="gutter-btn" aria-label="Add block below" onClick={p.onAddBelow}><Plus size={14} /></button>
          <button type="button" className="gutter-btn" aria-label="Block options" draggable onDragStart={p.onDragStart} onDragEnd={p.onDragEnd} onClick={p.onOpenMenu}><GripVertical size={14} /></button>
        </div>
        <div className="block-body" style={{ flex: 1 }}><hr className="divider-line" /></div>
      </div>
    );
  }

  const isTodo = blk.type === "todo";
  const rowCls = `block-row b-${blk.type} ${isTodo && blk.checked ? "b-todo-checked" : ""} ${isTodo ? "block-todo" : ""} ${p.isDragOver ? "selected-block" : ""}`;

  return (
    <div className={rowCls} data-block-id={blk.id}
      onDragOver={(e) => { e.preventDefault(); p.onDragEnter(); }} onDrop={(e) => { e.preventDefault(); p.onDrop(e); }}>
      <div className="block-gutter">
        <button type="button" className="gutter-btn" aria-label="Add block below" onClick={p.onAddBelow}><Plus size={14} /></button>
        <button
          type="button" className="gutter-btn" aria-label="Drag to reorder, click for options"
          draggable onDragStart={p.onDragStart} onDragEnd={p.onDragEnd}
          onClick={p.onOpenMenu}
        ><GripVertical size={14} /></button>
      </div>
      {isTodo && (
        <button type="button" className={`todo-check ${blk.checked ? "on" : ""}`} onClick={p.onToggleCheck} aria-label={blk.checked ? "Mark not done" : "Mark done"} aria-pressed={!!blk.checked}>
          {blk.checked && <Check size={13} strokeWidth={3.5} />}
        </button>
      )}
      <div className="block-body" data-n={p.num ? `${p.num}.` : undefined} style={{ position: "relative" }}>
        <div
          ref={setEl}
          className="block-editable"
          contentEditable
          suppressContentEditableWarning
          spellCheck
          data-placeholder={PLACEHOLDERS[blk.type]}
          data-block-id={blk.id}
          role="textbox"
          aria-label={`${blk.type} block`}
          onKeyDown={p.onKeyDown}
          onInput={(e) => p.onInput(e.currentTarget)}
          onMouseDown={(e) => {
            const t = e.target as HTMLElement;
            if (t.closest(".wiki")) e.preventDefault();
          }}
        />
        {p.slashOpen && (
          <div className="popover" style={{ left: 8, top: "100%", marginTop: 4, minWidth: 280, maxHeight: "min(55vh, 440px)", overflowY: "auto" }} role="listbox" aria-label="Block types">
            <div className="menu-head">Basic blocks {p.slashItems.length === 0 && "— no match"}</div>
            {p.slashItems.map((m, i) => (
              <button
                key={m.type} type="button"
                className={`menu-item ${i === p.slashIndex ? "sel" : ""}`}
                onMouseDown={(e) => { e.preventDefault(); p.onSlashPick(m.type); }}
                onMouseEnter={() => { /* hover handled by index state in parent via keyboard mostly */ }}
              >
                <span className="mic">{TURN_ICONS[m.type]}</span>
                <span><span className="mlabel">{m.label}</span><span className="mhint">{m.hint}</span></span>
                {i === p.slashIndex && <ChevronRight size={14} style={{ marginLeft: "auto", color: "var(--ink-3)" }} />}
              </button>
            ))}
            {p.slashItems.length === 0 && <div style={{ padding: "8px 10px", fontSize: 13, color: "var(--ink-3)" }}>Try "heading", "todo", "quote"…</div>}
          </div>
        )}
      </div>
      {blk.type === "text" && blk.html === "" && <span style={{ display: "none" }}><Type size={1} /></span>}
    </div>
  );
}
