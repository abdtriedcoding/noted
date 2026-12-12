/* eslint-disable react/no-unescaped-entities, @typescript-eslint/prefer-nullish-coalescing, @typescript-eslint/prefer-optional-chain, @typescript-eslint/no-unnecessary-type-assertion -- ported verbatim from the verified Quire build; `||` fallbacks are intentional (empty-string defaults) */
export type BlockType =
  | "text" | "h1" | "h2" | "h3" | "bullet" | "numbered"
  | "todo" | "quote" | "callout" | "divider" | "code" | "image" | "youtube";

export interface Block {
  id: string;
  type: BlockType;
  html: string; // inner HTML, wikilinks stored as [[Title]]
  checked?: boolean;
  src?: string; // image/youtube source URL (youtube: raw watch/share URL or embed URL)
  alt?: string;
}

export type ColType = "text" | "select" | "multi" | "number" | "date" | "checkbox";
export interface Column {
  id: string;
  name: string;
  type: ColType;
  options?: string[];
}
export interface DbRow {
  id: string;
  cells: Record<string, string | boolean>;
}

export interface Page {
  id: string;
  title: string;
  icon: string;
  cover: string | null; // gradient key or null
  parentId: string | null;
  favorite: boolean;
  trashed: boolean;
  kind: "doc" | "database";
  isPublished?: boolean;
  blocks: Block[];
  columns?: Column[];
  rows?: DbRow[];
  dbView?: "table" | "board";
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Workspace {
  name: string;
  userName: string;
  theme: "light" | "dark" | "system";
  resolvedTheme?: "light" | "dark";
  onboarded: boolean;
  image?: string;
  userEmail?: string;
  userImage?: string;
}

export interface AppState {
  workspace: Workspace;
  pages: Page[];
  activePageId: string | null;
  surface: "home" | "page" | "trash" | "search";
  searchQuery: string;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const b = (type: BlockType, html = "", checked?: boolean): Block => ({
  id: uid(),
  type,
  html,
  ...(checked !== undefined ? { checked } : {}),
});

export const stripHtml = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\[\[/g, "")
    .replace(/\]\]/g, "")
    .trim();

export const plainText = (html: string) => stripHtml(html);

export const wordCount = (page: Page) => {
  if (page.kind === "database") return 0;
  const text = page.blocks.map((x) => stripHtml(x.html)).join(" ");
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
};

export const COVERS: Record<string, string> = {
  dawn: "linear-gradient(120deg,#f6c177 0%,#e8833a 45%,#c95d63 100%)",
  meadow: "linear-gradient(120deg,#a8d5a2 0%,#5e9b76 55%,#2f6b4f 100%)",
  ocean: "linear-gradient(120deg,#9db8f5 0%,#4a5fe0 55%,#2b3a9e 100%)",
  dusk: "linear-gradient(120deg,#c9b8f5 0%,#8b7ae0 55%,#5b4db3 100%)",
  sand: "linear-gradient(120deg,#f2e3c2 0%,#dfc084 55%,#b98a3e 100%)",
  night: "linear-gradient(120deg,#3a3f5c 0%,#23263d 60%,#14161f 100%)",
  paper: "linear-gradient(120deg,#faf6ea 0%,#efe4c8 60%,#e2d2a8 100%)",
};

export const PAGE_ICONS = [
  "📄", "☀️", "🌿", "📌", "💡", "📚", "🎯", "🧭", "✈️", "🏠", "💼", "🎨",
  "🧪", "📝", "⭐", "🔥", "🌙", "🍳", "🏃", "💰", "🎓", "❤️", "🌊", "🏔️",
  "🚀", "🧠", "📊", "🗂️", "🎵", "🌸", "🐾", "⚡",
];

export const BLOCK_MENU: { type: BlockType; label: string; hint: string; keywords: string }[] = [
  { type: "text", label: "Text", hint: "Plain paragraph", keywords: "text paragraph plain" },
  { type: "h1", label: "Heading 1", hint: "Big section title", keywords: "h1 heading title big" },
  { type: "h2", label: "Heading 2", hint: "Medium heading", keywords: "h2 heading medium" },
  { type: "h3", label: "Heading 3", hint: "Small heading", keywords: "h3 heading small" },
  { type: "bullet", label: "Bulleted list", hint: "A simple bullet point", keywords: "bullet list point" },
  { type: "numbered", label: "Numbered list", hint: "Steps in order", keywords: "numbered list steps ordered" },
  { type: "todo", label: "To-do", hint: "A checkbox you can tick", keywords: "todo task checkbox check" },
  { type: "quote", label: "Quote", hint: "Capture a quotation", keywords: "quote quotation" },
  { type: "callout", label: "Callout", hint: "Make text stand out", keywords: "callout note highlight" },
  { type: "code", label: "Code", hint: "A code snippet", keywords: "code snippet mono" },
  { type: "image", label: "Image", hint: "Upload an image", keywords: "image picture photo upload" },
  { type: "youtube", label: "YouTube", hint: "Embed a YouTube video", keywords: "youtube video embed" },
  { type: "divider", label: "Divider", hint: "A horizontal rule", keywords: "divider rule separator line" },
];

export type TemplateKey = "blank" | "journal" | "project" | "reading" | "meeting" | "database";

export interface Template {
  key: TemplateKey;
  name: string;
  blurb: string;
  icon: string;
}

export const TEMPLATES: Template[] = [
  { key: "blank", name: "Blank page", blurb: "Start from an empty sheet of paper.", icon: "📄" },
  { key: "journal", name: "Daily journal", blurb: "Today's intentions, three wins, one lesson.", icon: "☀️" },
  { key: "project", name: "Project plan", blurb: "Goals, milestones, tasks and decisions.", icon: "🎯" },
  { key: "reading", name: "Reading list", blurb: "A table for books you're reading and loved.", icon: "📚" },
  { key: "meeting", name: "Meeting notes", blurb: "Agenda, discussion and actions agreed.", icon: "🗂️" },
  { key: "database", name: "Tracker database", blurb: "A flexible table you can shape your way.", icon: "📊" },
];

const today = () =>
  new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

export function templatePage(key: TemplateKey, title?: string): Omit<Page, "id" | "createdAt" | "updatedAt"> {
  const now = Date.now();
  const base = {
    title: title ?? "",
    icon: "📄",
    cover: null as string | null,
    parentId: null as string | null,
    favorite: false,
    trashed: false,
    tags: [] as string[],
    createdAt: now,
  };
  switch (key) {
    case "journal":
      return {
        ...base, title: title || today(), icon: "☀️", cover: "dawn",
        kind: "doc",
        blocks: [
          b("h2", "Three intentions for today"),
          b("numbered", "One small thing first."),
          b("numbered", ""),
          b("numbered", ""),
          b("h2", "Three wins"),
          b("todo", "Something good that happened.", false),
          b("todo", "", false),
          b("h2", "One lesson"),
          b("text", "What did today teach me?"),
          b("callout", "Write it while it's fresh — future you says thanks."),
          b("text", ""),
        ],
      };
    case "project":
      return {
        ...base, title: title || "Untitled project", icon: "🎯", cover: "ocean",
        kind: "doc",
        blocks: [
          b("callout", "What does done look like? One sentence, no jargon."),
          b("h1", "Goals"),
          b("bullet", "The outcome that matters most"),
          b("bullet", "How we'll know it's working"),
          b("h1", "Milestones"),
          b("todo", "Milestone one — date", false),
          b("todo", "Milestone two — date", false),
          b("todo", "Launch / ship — date", false),
          b("h1", "Decisions"),
          b("text", "Date — decision — why. Keep this log short and honest."),
          b("text", ""),
        ],
      };
    case "meeting":
      return {
        ...base, title: title || `Meeting — ${today()}`, icon: "🗂️",
        kind: "doc",
        blocks: [
          b("text", "<b>Attendees:</b> "),
          b("h2", "Agenda"),
          b("numbered", ""),
          b("numbered", ""),
          b("h2", "Discussion"),
          b("text", ""),
          b("h2", "Actions"),
          b("todo", "Action — owner — by when", false),
          b("todo", "", false),
          b("text", ""),
        ],
      };
    case "reading":
      return {
        ...base, title: title || "Reading list", icon: "📚", cover: "sand",
        kind: "database", blocks: [], dbView: "table",
        columns: [
          { id: uid(), name: "Title", type: "text" },
          { id: uid(), name: "Author", type: "text" },
          { id: uid(), name: "Status", type: "select", options: ["Reading", "Finished", "Want to read"] },
          { id: uid(), name: "Rating", type: "number" },
          { id: uid(), name: "Loved it", type: "checkbox" },
        ],
        rows: [
          { id: uid(), cells: {} },
          { id: uid(), cells: {} },
        ],
      };
    case "database":
      return {
        ...base, title: title || "Untitled tracker", icon: "📊",
        kind: "database", blocks: [], dbView: "table",
        columns: [
          { id: uid(), name: "Name", type: "text" },
          { id: uid(), name: "Status", type: "select", options: ["Not started", "In progress", "Done"] },
          { id: uid(), name: "Due", type: "date" },
          { id: uid(), name: "Notes", type: "text" },
        ],
        rows: [{ id: uid(), cells: {} }, { id: uid(), cells: {} }],
      };
    default:
      return { ...base, title: title || "", kind: "doc", blocks: [b("text", "")] };
  }
}

export function seedState(userName: string, workspaceName: string, picked: TemplateKey[]): AppState {
  const now = Date.now();
  const pages: Page[] = [];
  const mk = (p: ReturnType<typeof templatePage> & { favorite?: boolean; tags?: string[] }): Page => {
    const page: Page = {
      id: uid(),
      ...p,
      favorite: p.favorite ?? false,
      tags: p.tags ?? [],
      createdAt: now - Math.floor(Math.random() * 86400000 * 3),
      updatedAt: now - Math.floor(Math.random() * 3600000 * 20),
    };
    pages.push(page);
    return page;
  };

  mk({
    ...templatePage("blank", "Welcome to Quire"),
    icon: "👋", cover: "dawn", favorite: true, tags: ["start here"],
    blocks: [
      b("text", `Hey ${userName.split(" ")[0] || "there"} — this is <b>your</b> second brain. Everything you write here is saved only in this browser, on this device. No account, no waiting.`),
      b("h2", "The three things to try first"),
      b("numbered", "Press <b>Enter</b> to start a new block, and type <b>/</b> to open the block menu — headings, to-dos, quotes and more."),
      b("numbered", "Press <b>Ctrl + K</b> anywhere to search every page and jump around instantly."),
      b("numbered", "Link pages together with double brackets around a page name — try [[Morning walks]] — and watch the Connections panel light up."),
      b("h2", "Shortcuts worth knowing"),
      b("bullet", "<b>#</b> + space makes a heading, <b>-</b> + space a bullet, <b>[]</b> + space a to-do"),
      b("bullet", "<b>Ctrl + N</b> new page · <b>Ctrl + Shift + H</b> home · <b>?</b> all shortcuts"),
      b("bullet", "Drag the ⋮⋮ handle to reorder blocks. Hover any block for its menu."),
      b("callout", "Tip: select any text while writing to get a little formatting bar — bold, italic, code."),
      b("h2", "Make it yours"),
      b("todo", "Rename this workspace from the sidebar", false),
      b("todo", "Star your favourite pages so they sit up top", false),
      b("todo", "Export a backup any time from Settings → Export workspace", false),
      b("text", ""),
    ],
  });

  const noticing = mk({
    ...templatePage("blank", "The art of noticing"),
    icon: "☀️", favorite: true, tags: ["essays", "creativity"],
    blocks: [
      b("text", "The more attention I pay to the little things, the more ideas seem to find me. Maybe creativity starts with looking a little longer."),
      b("h2", "An experiment for this week"),
      b("text", "Take a different route home every day. Photograph one thing I would normally walk past. Write down what made me stop."),
      b("text", "On Sunday, put the five photos side by side. Is there a thread between them?"),
      b("quote", "Attention is the rarest and purest form of generosity."),
      b("h2", "Notes on noticing"),
      b("bullet", "Light at 6pm on the same wall, four days running"),
      b("bullet", "The baker remembers orders — noticing people, not just bread"),
      b("bullet", "Related: [[Morning walks]] and [[Daily reflections]]"),
      b("text", ""),
    ],
  });

  mk({
    ...templatePage("blank", "Morning walks"),
    icon: "🌿", tags: ["health", "routines"],
    blocks: [
      b("text", "Twenty minutes, no headphones. The walk is the thinking."),
      b("h2", "The route"),
      b("numbered", "Down to the canal"),
      b("numbered", "Across the old bridge"),
      b("numbered", "Past the bakery — resist the croissant (mostly)"),
      b("h2", "What I've noticed"),
      b("bullet", "Herons at the same bend, every morning this month"),
      b("bullet", "Ideas arrive around minute twelve, never minute two"),
      b("text", "This connects to [[The art of noticing]] — same experiment, different shoes."),
      b("todo", "Walk tomorrow before 8am", false),
      b("text", ""),
    ],
  });

  mk({
    ...templatePage("blank", "Dolomites itinerary"),
    icon: "🏔️", cover: "meadow", favorite: true, tags: ["travel"],
    blocks: [
      b("callout", "Five days, rifugio to rifugio. Bags packed Friday night, train Saturday 7:12."),
      b("h2", "Day by day"),
      b("todo", "Day 1 — Lago di Braies at sunrise", true),
      b("todo", "Day 2 — Tre Cime loop, stay at Locatelli", false),
      b("todo", "Day 3 — Via ferrata intro with guide", false),
      b("todo", "Day 4 — Rest day, Cortina bookshops", false),
      b("todo", "Day 5 — Seceda ridgeline, train home", false),
      b("h2", "Packing"),
      b("bullet", "Boots broken in (the left one still complains)"),
      b("bullet", "Headlamp, poles, paper map — signal dies up there"),
      b("text", "Cross-check against [[Reading list]] — the mountaineering book lives there."),
      b("text", ""),
    ],
  });

  const readingTpl = templatePage("reading", "Reading list");
  const cols = readingTpl.columns!;
  const row = (title: string, author: string, status: string, rating: string, loved: boolean): DbRow => ({
    id: uid(),
    cells: { [cols[0]!.id]: title, [cols[1]!.id]: author, [cols[2]!.id]: status, [cols[3]!.id]: rating, [cols[4]!.id]: loved },
  });
  mk({
    ...readingTpl, favorite: false, tags: ["books"],
    rows: [
      row("The Creative Act", "Rick Rubin", "Finished", "5", true),
      row("Four Thousand Weeks", "Oliver Burkeman", "Reading", "", false),
      row("The Mountain Story", "Claudio B", "Want to read", "", false),
      row("Piranesi", "Susanna Clarke", "Finished", "4", true),
      row("Braiding Sweetgrass", "Robin Wall Kimmerer", "Want to read", "", false),
    ],
  });

  mk({
    ...templatePage("project", "Ideas for later"),
    icon: "💡", tags: ["ideas"],
    blocks: [
      b("text", "A parking lot for half-formed ideas. [[Project ideas]] need room to be unfinished."),
      b("todo", "A neighbourhood tool library — share drills, ladders, pressure washers", false),
      b("todo", "Slow newsletter: one noticed thing, every Sunday", false),
      b("todo", "Printed zine of morning-walk photos", false),
      b("bullet", "Follow up the noticing experiment — see [[The art of noticing]]"),
      b("text", ""),
    ],
  });

  mk({
    ...templatePage("journal"),
    icon: "🌙", tags: ["journal"],
    blocks: [
      b("h2", "Three intentions for today"),
      b("numbered", "Write before checking anything."),
      b("numbered", "One walk, no phone."),
      b("numbered", "Leave the desk by six."),
      b("h2", "Three wins"),
      b("todo", "Shipped the hard email", true),
      b("todo", "Finished chapter four", true),
      b("todo", "Called Mum", false),
      b("h2", "One lesson"),
      b("text", "Small starts beat perfect plans. Again."),
      b("text", ""),
    ],
  });

  // Apply onboarding template picks as extra pages (skip duplicates of seeded pages)
  for (const key of picked) {
    if (key === "blank") continue;
    const t = templatePage(key);
    if (pages.some((p) => p.title.toLowerCase() === t.title.toLowerCase())) continue;
    mk({ ...t, tags: ["from setup"] });
  }

  return {
    workspace: { name: workspaceName, userName, theme: "light", onboarded: true },
    pages,
    activePageId: noticing.id,
    surface: "page",
    searchQuery: "",
  };
}

export function emptyState(): AppState {
  return {
    workspace: { name: "My workspace", userName: "", theme: "light", onboarded: false },
    pages: [],
    activePageId: null,
    surface: "home",
    searchQuery: "",
  };
}

export const pageLinks = (page: Page): string[] => {
  const out: string[] = [];
  for (const blk of page.blocks) {
    const m = blk.html.matchAll(/\[\[([^\]]+)\]\]/g);
    for (const x of m) out.push((x[1] ?? "").trim());
  }
  return out;
};

export const findPageByTitle = (pages: Page[], title: string) =>
  pages.find((p) => !p.trashed && p.title.toLowerCase() === title.toLowerCase());

export const childrenOf = (pages: Page[], parentId: string | null) =>
  pages.filter((p) => !p.trashed && p.parentId === parentId);

export const timeAgo = (ts: number) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export const pageToMarkdown = (page: Page) => {
  const lines: string[] = [`# ${page.icon} ${page.title || "Untitled"}`, ""];
  if (page.kind === "database" && page.columns && page.rows) {
    lines.push(`| ${page.columns.map((c) => c.name).join(" | ")} |`);
    lines.push(`| ${page.columns.map(() => "---").join(" | ")} |`);
    for (const r of page.rows) {
      lines.push(`| ${page.columns.map((c) => String(r.cells[c.id] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`);
    }
    return lines.join("\n");
  }
  let n = 0;
  for (const blk of page.blocks) {
    const t = stripHtml(blk.html);
    switch (blk.type) {
      case "h1": lines.push(`# ${t}`, ""); n = 0; break;
      case "h2": lines.push(`## ${t}`, ""); n = 0; break;
      case "h3": lines.push(`### ${t}`, ""); n = 0; break;
      case "bullet": lines.push(`- ${t}`); n = 0; break;
      case "numbered": lines.push(`${++n}. ${t}`); break;
      case "todo": lines.push(`- [${blk.checked ? "x" : " "}] ${t}`); n = 0; break;
      case "quote": lines.push(`> ${t}`, ""); n = 0; break;
      case "callout": lines.push(`> 💡 ${t}`, ""); n = 0; break;
      case "divider": lines.push("---", ""); n = 0; break;
      case "code": lines.push("```", t, "```", ""); n = 0; break;
      case "image": lines.push(`![${blk.alt ?? ""}](${blk.src ?? ""})`, ""); n = 0; break;
      case "youtube": lines.push(`[YouTube video](${blk.src ?? ""})`, ""); n = 0; break;
      default: lines.push(t, ""); n = 0;
    }
  }
  return lines.join("\n");
};

export const download = (filename: string, content: string, type = "text/plain") => {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
};
