# Quire — a second brain for your ideas

![Next.js](https://img.shields.io/badge/Next.js%2015-black?style=flat-square&logo=nextdotjs)
![React](https://img.shields.io/badge/React%2019-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Convex](https://img.shields.io/badge/Convex-000000?style=flat-square&logo=convex&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white)

Quire is a calm, connected workspace for notes, ideas, projects, and reading — a Notion-style block editor on a "paper notebook" design system (warm cream paper, ink serif headlines, an orbital-blue accent), backed by a real database and auth instead of browser storage. Write with slash commands, link pages together with `[[double brackets]]`, publish any page to a public read-only link, and jump anywhere with `Ctrl+K`.

![Quire landing page](docs/after-landing-desktop.png)

## Before / After

The app originally shipped as **Noted** (2024-era Next.js + Novel editor). The screenshots below are authentic captures: the *before* shots are from the still-live original deployment, the *after* shots from this rebuild running against the same Convex backend and the same test workspace.

**Before — the original Noted landing (live deployment, captured 2026-12-12):**

![Before: original Noted landing](docs/before-landing-desktop.png)

**Before — the original workspace UI.** Note the flat sidebar and the old demo data baked into the marketing page. Pages written by the new editor aren't readable here because their content lives in the new `blocksData` field the old editor doesn't know about — in the rebuilt app they round-trip through a Novel-JSON converter instead.

![Before: original Noted workspace](docs/before-workspace-desktop.png)

**After — Quire:**

![After: Quire landing](docs/after-landing-desktop.png)
![After: Quire workspace with block editor and connections panel](docs/after-workspace-desktop.png)

### Feature gallery

| Publish popover | Dark mode |
|---|---|
| ![Publish popover](docs/after-publish-popover.png) | ![Dark mode workspace](docs/after-workspace-dark.png) |

| Mobile landing — after | Mobile landing — before |
|---|---|
| ![Mobile landing after](docs/after-landing-mobile.png) | ![Mobile landing before](docs/before-landing-mobile.png) |

Highlights: block editor (headings, lists, to-dos, quotes, callouts, code, images, YouTube embeds, dividers) with slash menu, markdown shortcuts, drag reorder, and undo; table + board databases; `[[wikilink]]` connections graph with linked-from/linked-back lists; command palette (`Ctrl+K`); pages publish to public read-only `/preview/:id` links; nested pages, favorites, tags, trash with restore and permanent delete.

## Experiment

> **One-shot autonomous rebuild.** This redesign and rebuild was executed autonomously by **Muse Ember 1.1 Free (`opencode/muse-ember-1.1-free`)** running in OpenCode: the model explored the original codebase → redesigned the frontend around a new paper-notebook design system → rebuilt every feature on the existing Convex backend → tested live in a real browser (including a diff-audit against the original to restore lost functionality) → pushed this commit. The human (repo owner) gave the brief and reviewed the result; no human wrote the rebuild code.

## Run it

Prerequisites: [Bun](https://bun.sh) (or Node 18+) and a [Convex](https://convex.dev) deployment.

```bash
git clone https://github.com/abdtriedcoding/noted.git
cd noted
bun install

# 1. Create / link a Convex deployment and push the schema + functions
bunx convex dev        # logs in, creates/links a deployment, writes NEXT_PUBLIC_CONVEX_URL + CONVEX_DEPLOYMENT to .env.local

# 2. Fill in the remaining env vars in .env.local (see table below)

# 3. Run
bun run dev            # http://localhost:3000
```

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | Yes | Convex deployment URL (written by `convex dev`) |
| `CONVEX_DEPLOYMENT` | Yes | Convex deployment name (written by `convex dev`) |
| `EDGE_STORE_ACCESS_KEY` / `EDGE_STORE_SECRET_KEY` | For cover uploads | [EdgeStore](https://edgestore.dev) keys for workspace/cover images |
| `BLOB_READ_WRITE_TOKEN` | For editor image uploads | [Vercel Blob](https://vercel.com/storage/blob) token used by `/api/upload` |

Auth providers (GitHub/Google/password) are configured server-side in the Convex deployment (`convex/auth.ts`, secrets live in the deployment env, not in `.env.local`). If the project is also deployed on Vercel, make sure `NEXT_PUBLIC_CONVEX_URL` exists there too — it is not set by `vercel env pull` (Convex CLI manages it locally).

## Architecture

- **App routes** — `(marketing)` landing, `(auth)` sign-in/up, `(workspace)` the Quire shell at `/workspace/[workspaceId]`, `(preview)` public read-only pages at `/preview/[documentId]`, `api/edgestore` + `api/upload` for files.
- **Backend (unchanged in spirit)** — Convex tables `workspaces` + `documents`, Convex Auth, EdgeStore buckets. The rebuild only *added* optional fields (`parentId`, `favorite`, `tags`, `kind`, `blocksData`, gradient `cover`, `updatedAt`) and hardened a few queries with workspace-ownership checks.
- **Frontend** — `components/quire/` holds the whole Quire UI. `store-convex.tsx` adapts Convex docs to the editor's page model with debounced, merged writes; `Editor.tsx` is a custom block editor (contentEditable blocks, slash menu, wikilinks); databases store `{columns, rows, dbView}` as JSON in `blocksData`.
- **Legacy compatibility** — documents written by the old Novel editor (JSON in `content`) are converted to Quire blocks on open (`tiptapToBlocks`), and the public preview still falls back to the original Novel renderer for them.
- **Styling** — Quire's token CSS (`components/quire/quire.css`, loaded after Tailwind) on top of shadcn/Tailwind for auth and legacy surfaces; the visual agent bridged the two theme systems (`[data-theme]` ↔ next-themes `.dark`) so light/dark/system agree everywhere.

## What changed (before → now)

| Area | Before (Noted) | Now (Quire) |
|---|---|---|
| Landing | Stock SaaS hero + fake demo data | Paper-notebook landing with interactive scraps and click-through preview |
| Editor | Novel/Tiptap, mutation-per-keystroke saves | Custom block editor: slash menu, drag reorder, undo, colors, link popover, debounced single-flight saves |
| Images in pages | Novel upload plugin (paste/drop/slash) | Rebuilt: image blocks via slash/paste/drop to `/api/upload` (Vercel Blob) |
| Embeds | YouTube/Twitter slash + paste rules | YouTube blocks rebuilt; Twitter embeds not rebuilt (fragile in the original — see Limitations) |
| Pages structure | Flat list, no nesting/favorites/tags | Nested page tree, favorites, tags, subpages |
| Databases | None | Table + board views with 6 column types, filters, drag-between-stages |
| Search | Title-only cmdk | Scored palette over titles, tags, body text, and database cells; create-from-query; commands |
| Share | Publish popover (present, with a submitting-state bug) | Faithful rebuild: popover with live URL, copy feedback, proper pending states; archiving revokes publication |
| Workspace switching | Discord-style rail | Workspace switcher in the sidebar menu (incl. uploaded workspace avatars) |
| Trash | Popover list | Full trash surface: filter, open archived page with restore/delete banner, subtree cascade |
| Save safety | Per-keystroke mutations; several race/loss bugs | Debounced merged writes, flush on hide/unload, failure toasts instead of silent loss |
| Codebase | 2024 template + incomplete flows (signup Google button wired to GitHub, workspace-create save-guard bug, per-keystroke writes) | ~55 dead files and 10 unused deps removed, bugs above fixed, `tsc` + production build clean |

## Limitations

Honest list — things that are intentionally not there or known rough edges:

- **Twitter/X embeds are not rebuilt** (the original's ID extraction broke on trailing slashes/queries and needed the syndication API); legacy tweet nodes degrade to a text link.
- Slash menu triggers at block start (not mid-sentence), and markdown shortcuts don't fire inside quote blocks — both inherited from the rebuilt editor's design.
- Code highlighting renders in preview only; the editor's code blocks are plain monospace (highlighting spans in the editable surface would corrupt caret math).
- Databases always render as a table on public preview pages (no board view there).
- Concurrent editing of the same page from two tabs is last-writer-wins per block sync — no live cursors/presence.
- `@convex-dev/auth`'s client occasionally shows a browser `beforeunload` prompt on full-page navigations; that's library behavior, not app code.
- Publishes are public-link read-only pages; there are no per-user share permissions, comments, or version history.
- The OG thumbnail in metadata is still the legacy image asset.

## License

See [license.md](license.md).
