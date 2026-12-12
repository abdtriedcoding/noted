'use client'

import { Check } from 'lucide-react'
import Link from 'next/link'

import { type Doc } from '@/convex/_generated/dataModel'

import { renderBlockHtml, youtubeIdFromUrl } from './Editor'
import { COVERS, stripHtml, type Block, type Column, type DbRow } from './model'
import { common, createLowlight } from 'lowlight'

const lowlight = createLowlight(common)

type HastNode = {
  type?: string
  value?: string
  tagName?: string
  properties?: { className?: string[] }
  children?: HastNode[]
}

function hastToHtml(node: HastNode): string {
  if (node.type === 'text') {
    return (node.value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  }
  const inner = (node.children ?? []).map(hastToHtml).join('')
  if (node.type === 'element' && node.tagName) {
    const cls = node.properties?.className?.length ? ` class="${node.properties.className.join(' ')}"` : ''
    return `<${node.tagName}${cls}>${inner}</${node.tagName}>`
  }
  return inner
}

function highlightedCodeHtml(plain: string): string {
  try {
    const tree = lowlight.highlightAuto(plain) as unknown as HastNode
    return hastToHtml(tree)
  } catch {
    return plain.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  }
}

function previewHtml(blk: Block): string {
  if (blk.type === 'code') return highlightedCodeHtml(stripHtml(blk.html))
  // Wikilinks render as plain text on public pages (no navigation target).
  return renderBlockHtml(blk.html).replace(/<span class="wiki"[^>]*>(.*?)<\/span>/g, '$1')
}

interface DbData {
  columns: Column[]
  rows: DbRow[]
  dbView?: 'table' | 'board'
}

export function PreviewBlocks({ doc }: { doc: Doc<'documents'> }) {
  let blocks: Block[] = []
  let db: DbData | null = null
  try {
    const parsed = JSON.parse(doc.blocksData ?? '')
    if (doc.kind === 'database') db = parsed as DbData
    else if (Array.isArray(parsed)) blocks = parsed as Block[]
  } catch {
    /* legacy docs handled by caller */
  }

  // '' is the cleared-field sentinel: ?? would let coverImage:'' shadow a
  // gradient cover, so mirror docToPage's truthy fallthrough.
  const cover = doc.coverImage ? doc.coverImage : doc.cover ? doc.cover : null

  let num = 0
  const numbered = blocks.map((blk) => {
    if (blk.type === 'numbered') {
      num += 1
      return num
    }
    num = 0
    return 0
  })

  return (
    <div className="landing" style={{ minHeight: '100vh' }}>
      <div className="page-doc" style={{ background: 'var(--surface)', minHeight: '100vh', paddingBottom: 120 }}>
        {cover &&
          (cover.startsWith('http') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="cover-img" src={cover} alt="" />
          ) : (
            <div className="cover" style={{ background: COVERS[cover] ?? COVERS.paper }} aria-hidden="true" />
          ))}

        <div className="page-head" style={cover ? { marginTop: doc.icon ? -60 : -34 } : undefined}>
          {doc.icon && <div className="page-icon-btn small" aria-hidden="true">{doc.icon}</div>}
          <h1
            style={{
              fontFamily: 'var(--serif)',
              fontSize: 40,
              fontWeight: 600,
              lineHeight: 1.15,
              margin: '0 0 18px',
              overflowWrap: 'break-word',
            }}
          >
            {doc.title || 'Untitled'}
          </h1>
        </div>

        {db ? (
          <div className="db-wrap">
            <div className="db-table-wrap">
              <table className="db">
                <thead>
                  <tr>
                    {db.columns.map((c) => (
                      <th key={c.id}>{c.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {db.rows.map((r) => (
                    <tr key={r.id}>
                      {db.columns.map((c) => (
                        <td key={c.id} style={{ padding: '10px 12px', fontSize: 14.5 }}>
                          {String(r.cells[c.id] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {db.rows.length === 0 && <div className="db-empty">This database is empty.</div>}
            </div>
          </div>
        ) : (
          <div className="blocks">
            {blocks.map((blk, i) =>
              blk.type === 'divider' ? (
                <hr key={blk.id} className="divider-line" />
              ) : blk.type === 'image' ? (
                blk.src ? (
                  <figure key={blk.id} className="block-image" style={{ margin: 0 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={blk.src} alt={blk.alt ?? ''} />
                  </figure>
                ) : null
              ) : blk.type === 'youtube' ? (
                (() => {
                  const ytId = blk.src ? youtubeIdFromUrl(blk.src) : null
                  return ytId ? (
                    <div key={blk.id} className="block-youtube">
                      <div className="yt-wrap">
                        <iframe
                          src={`https://www.youtube.com/embed/${ytId}`}
                          title="YouTube video"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  ) : null
                })()
              ) : (
                <div key={blk.id} className={`block-row b-${blk.type} ${blk.type === 'todo' && blk.checked ? 'b-todo-checked' : ''} ${blk.type === 'todo' ? 'block-todo' : ''}`}>
                  {blk.type === 'todo' && (
                    <span className={`todo-check ${blk.checked ? 'on' : ''}`} aria-hidden="true">
                      {blk.checked ? <Check size={13} strokeWidth={3.5} /> : null}
                    </span>
                  )}
                  <div className="block-body" data-n={numbered[i] ? `${numbered[i]}.` : undefined}>
                    <div
                      className="block-editable"
                      dangerouslySetInnerHTML={{ __html: previewHtml(blk) }}
                    />
                  </div>
                </div>
              ),
            )}
          </div>
        )}

        <p style={{ marginTop: 48, fontSize: 13, color: 'var(--ink-3)' }}>
          Published with Quire · <Link href="/" style={{ color: 'var(--q-accent)' }}>quire</Link>
        </p>
      </div>
    </div>
  )
}
