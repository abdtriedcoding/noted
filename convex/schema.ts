import { authTables } from '@convex-dev/auth/server'
import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  ...authTables,

  workspaces: defineTable({
    userId: v.string(),
    name: v.string(),
    image: v.string(),
  }).index('by_user', ['userId']),

  documents: defineTable({
    workspaceId: v.string(),
    userId: v.string(),
    title: v.string(),
    isArchived: v.boolean(),
    isPublished: v.boolean(),
    icon: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    content: v.optional(v.string()),
    // Quire integration (all optional/backward-compatible):
    parentId: v.optional(v.string()),
    favorite: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
    kind: v.optional(v.union(v.literal('doc'), v.literal('database'))),
    // JSON payload: Block[] for doc kind, {columns,rows,dbView} for database kind
    blocksData: v.optional(v.string()),
    // gradient cover key (coverImage above remains the uploaded-image cover)
    cover: v.optional(v.string()),
    updatedAt: v.optional(v.number()),
  }).index('by_workspace', ['workspaceId']),
})
