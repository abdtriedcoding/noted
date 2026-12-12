import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'

import type { Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'

/**
 * The client adapter encodes "clear this field" as '' for optional string
 * fields (parentId/cover/coverImage/icon). Normalise '' -> undefined here so
 * the stored document has the field ABSENT, never an empty-string sentinel
 * (an '' parentId would orphan the page: root listings match parentId===null).
 */
const emptyToUndefined = (value: string | undefined) => (value ? value : undefined)

/** Validate an optional parent: must exist in the same workspace, owned by
 * the caller, not the document itself, and must not create a cycle. */
async function assertValidParent(
  ctx: MutationCtx,
  parentId: string | undefined,
  workspaceId: string,
  userId: string,
  selfId?: Id<'documents'>,
) {
  if (!parentId) return
  if (selfId && parentId === selfId) {
    throw new Error('A page cannot be its own parent')
  }
  const parent = await ctx.db.get(parentId as Id<'documents'>)
  if (!parent || parent.workspaceId !== workspaceId || parent.userId !== userId) {
    throw new Error('Unauthorized parent')
  }
  if (selfId) {
    const seen = new Set<string>()
    let cur: typeof parent | null | undefined = parent
    while (cur?.parentId) {
      if (cur.parentId === selfId) {
        throw new Error('A page cannot be nested inside its own subtree')
      }
      if (seen.has(cur._id)) break
      seen.add(cur._id)
      cur = await ctx.db.get(cur.parentId as Id<'documents'>)
    }
  }
}

export const createWorkspace = mutation({
  args: {
    name: v.string(),
    image: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.insert('workspaces', {
      userId,
      name: args.name,
      image: args.image,
    })

    return workspace
  },
})

export const getWorkspaces = query({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspaces = await ctx.db
      .query('workspaces')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .collect()

    return workspaces
  },
})

export const getWorkspaceById = query({
  args: {
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const { workspaceId } = args
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace?.userId !== userId) {
      throw new Error('Not authenticated')
    }

    return workspace
  },
})

export const createDocument = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    // Quire integration (optional; existing callers unaffected)
    title: v.optional(v.string()),
    icon: v.optional(v.string()),
    cover: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    parentId: v.optional(v.string()),
    favorite: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
    kind: v.optional(v.union(v.literal('doc'), v.literal('database'))),
    blocksData: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace.userId !== userId) {
      throw new Error('Not authenticated')
    }

    const parentId = emptyToUndefined(args.parentId)
    await assertValidParent(ctx, parentId, args.workspaceId, userId)

    const document = await ctx.db.insert('documents', {
      workspaceId: args.workspaceId,
      userId,
      title: args.title ?? 'Untitled',
      isArchived: false,
      isPublished: false,
      icon: emptyToUndefined(args.icon),
      cover: emptyToUndefined(args.cover),
      coverImage: emptyToUndefined(args.coverImage),
      parentId,
      favorite: args.favorite,
      tags: args.tags,
      kind: args.kind,
      blocksData: args.blocksData,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const renameWorkspace = mutation({
  args: {
    workspaceId: v.id('workspaces'),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace.userId !== userId) {
      throw new Error('Not authenticated')
    }

    return await ctx.db.patch(args.workspaceId, { name: args.name })
  },
})

export const getDocuments = query({
  args: {
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const { workspaceId } = args
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace.userId !== userId) {
      throw new Error('Not authenticated')
    }

    const documents = await ctx.db
      .query('documents')
      .withIndex('by_workspace', (q) => q.eq('workspaceId', workspaceId))
      .filter((q) => q.eq(q.field('isArchived'), false))
      .order('desc')
      .collect()

    return documents
  },
})

export const archiveDocument = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    const document = await ctx.db.patch(args.id, {
      isArchived: true,
      // Archiving revokes public access so restoring never silently
      // resurrects a live preview link.
      isPublished: false,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const getTrashDocuments = query({
  args: {
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace.userId !== userId) {
      throw new Error('Not authenticated')
    }

    const documents = await ctx.db
      .query('documents')
      .withIndex('by_workspace', (q) => q.eq('workspaceId', args.workspaceId))
      .filter((q) => q.eq(q.field('isArchived'), true))
      .order('desc')
      .collect()

    return documents
  },
})

export const removeDocument = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    const document = await ctx.db.delete(args.id)

    return document
  },
})

export const restoreDocument = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    const document = await ctx.db.patch(args.id, {
      isArchived: false,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const getDocumentById = query({
  args: {
    documentId: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    const document = await ctx.db.get(args.documentId)

    if (!document) {
      throw new Error('Not found')
    }

    if (document.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    if (document.userId !== userId) {
      throw new Error('Unauthorized')
    }

    return document
  },
})

export const updateDocument = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
    title: v.optional(v.string()),
    content: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    icon: v.optional(v.string()),
    isPublished: v.optional(v.boolean()),
    // Quire integration (optional; existing callers unaffected)
    parentId: v.optional(v.string()),
    favorite: v.optional(v.boolean()),
    tags: v.optional(v.array(v.string())),
    kind: v.optional(v.union(v.literal('doc'), v.literal('database'))),
    blocksData: v.optional(v.string()),
    cover: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const { id, workspaceId, ...rest } = args

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    if (workspace.userId !== userId) {
      throw new Error('Unauthorized')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    // '' is the client's "clear field" sentinel: store absent, not ''.
    // Only touch keys the caller actually sent — assigning undefined to an
    // omitted key would DELETE that field on every unrelated patch.
    const patch: typeof rest = { ...rest }
    if (typeof patch.parentId === 'string') patch.parentId = emptyToUndefined(patch.parentId)
    if (typeof patch.cover === 'string') patch.cover = emptyToUndefined(patch.cover)
    if (typeof patch.coverImage === 'string') patch.coverImage = emptyToUndefined(patch.coverImage)
    if (typeof patch.icon === 'string') patch.icon = emptyToUndefined(patch.icon)

    if (patch.parentId !== undefined) {
      await assertValidParent(ctx, patch.parentId, args.workspaceId, userId, args.id)
    }

    if (patch.isPublished === true && existingDocument.isArchived) {
      throw new Error('Cannot publish an archived document')
    }

    const document = await ctx.db.patch(args.id, {
      ...patch,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const removeIcon = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    const document = await ctx.db.patch(args.id, {
      icon: undefined,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const removeCoverImage = mutation({
  args: {
    id: v.id('documents'),
    workspaceId: v.id('workspaces'),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)

    if (userId === null) {
      throw new Error('Not authenticated')
    }

    const workspace = await ctx.db.get(args.workspaceId)

    if (!workspace) {
      throw new Error('Not found')
    }

    const existingDocument = await ctx.db.get(args.id)

    if (!existingDocument) {
      throw new Error('Not found')
    }

    if (existingDocument.workspaceId !== args.workspaceId) {
      throw new Error('Unauthorized workspace.')
    }

    if (existingDocument.userId !== userId) {
      throw new Error('Unauthorized')
    }

    const document = await ctx.db.patch(args.id, {
      coverImage: undefined,
      updatedAt: Date.now(),
    })

    return document
  },
})

export const getPreviewDocumentById = query({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)

    if (!document) {
      return null
    }

    if (document.isPublished && !document.isArchived) {
      return document
    } else {
      return null
    }
  },
})
