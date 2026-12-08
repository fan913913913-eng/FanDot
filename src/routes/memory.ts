import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import type { Variables } from '../web-context.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  WorkspaceMemoryCreateSchema,
  WorkspaceMemoryForgetSchema,
  WorkspaceMemoryListQuerySchema,
  WorkspaceMemoryPatchSchema,
  WorkspaceMemoryResolveConflictSchema,
  WorkspaceMemorySearchQuerySchema,
  WorkspaceMemoryVersionsQuerySchema,
} from '../schemas.js';
import {
  createWorkspaceMemory,
  forgetWorkspaceMemory,
  getWorkspaceMemory,
  listWorkspaceMemory,
  listWorkspaceMemoryVersions,
  searchWorkspaceMemory,
  updateWorkspaceMemory,
  WorkspaceMemoryServiceError,
} from '../memory-service.js';
import {
  detectMemorySemanticConflict,
  selectMemoryConflictCandidates,
  type MemoryConflictReport,
} from '../memory-conflict.js';
import { logger } from '../logger.js';
import type { AuthUser } from '../types.js';

const memoryRoutes = new Hono<{ Variables: Variables }>();

function actor(user: AuthUser) {
  return { id: user.id, role: user.role };
}

function validationError(c: Context, details: unknown) {
  return c.json({ error: 'Invalid request', details }, 400);
}

function serviceError(c: Context, error: unknown): Response {
  if (error instanceof WorkspaceMemoryServiceError) {
    if (error.code === 'not_found') {
      return c.json({ error: 'Workspace memory not found' }, 404);
    }
    if (
      error.code === 'revision_conflict' ||
      error.code === 'idempotency_conflict'
    ) {
      return c.json(
        {
          error: error.code,
          message: error.message,
          currentRevision: error.details?.currentRevision,
          storeRevision: error.details?.storeRevision,
        },
        409,
      );
    }
    return c.json({ error: error.code, message: error.message }, 400);
  }
  logger.error({ err: error }, 'Workspace memory request failed');
  return c.json({ error: 'Workspace memory request failed' }, 500);
}

memoryRoutes.use('/workspaces/*', authMiddleware);
memoryRoutes.use(
  '/workspaces/*',
  bodyLimit({
    maxSize: 64 * 1024,
    onError: (c) =>
      c.json(
        { error: 'request_too_large', message: 'Memory request is too large' },
        413,
      ),
  }),
);

memoryRoutes.get('/workspaces/:workspaceJid/items/search', (c) => {
  const parsed = WorkspaceMemorySearchQuerySchema.safeParse(c.req.query());
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    return c.json(
      searchWorkspaceMemory({
        actor: actor(user),
        workspaceJid: c.req.param('workspaceJid'),
        query: parsed.data.q,
        kind: parsed.data.kind,
        limit: parsed.data.limit,
      }),
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

memoryRoutes.get('/workspaces/:workspaceJid/items/:itemId/versions', (c) => {
  const parsed = WorkspaceMemoryVersionsQuerySchema.safeParse(c.req.query());
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    return c.json(
      listWorkspaceMemoryVersions({
        actor: actor(user),
        workspaceJid: c.req.param('workspaceJid'),
        itemId: c.req.param('itemId'),
        limit: parsed.data.limit,
        cursor: parsed.data.cursor,
      }),
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

async function resolveConflictReportForItem(
  user: AuthUser,
  workspaceJid: string,
  item: {
    id: string;
    kind: 'fact' | 'decision' | 'lesson' | 'open_loop';
    title: string | null;
    content: string;
    canonicalKey: string | null;
  },
): Promise<MemoryConflictReport | undefined> {
  const report = await detectMemorySemanticConflict({
    actor: actor(user),
    workspaceJid,
    kind: item.kind,
    title: item.title,
    content: item.content,
    canonicalKey: item.canonicalKey,
    excludeItemId: item.id,
  });
  if (report.target) return report;

  const candidates = selectMemoryConflictCandidates({
    actor: actor(user),
    workspaceJid,
    title: item.title,
    content: item.content,
    canonicalKey: item.canonicalKey,
    excludeItemId: item.id,
    maxCandidates: 3,
  });
  const top = candidates[0];
  if (!top || (!top.exactKey && top.score < 0.15)) return undefined;
  return {
    relation: 'conflict',
    target: {
      id: top.item.id,
      title: top.item.title,
      content: top.item.content,
      revision: top.item.revision,
      kind: top.item.kind,
    },
    reason: report.reason || '与已有生效记忆主题高度相关，采纳此条时将取代该旧记忆',
    judgedBy: report.judgedBy === 'none' ? 'rule' : report.judgedBy,
  };
}

memoryRoutes.get('/workspaces/:workspaceJid/items/:itemId', async (c) => {
  try {
    const user = c.get('user') as AuthUser;
    const workspaceJid = c.req.param('workspaceJid');
    const result = getWorkspaceMemory({
      actor: actor(user),
      workspaceJid,
      itemId: c.req.param('itemId'),
    });
    if (result.item.status === 'conflicted') {
      const conflictReport = await resolveConflictReportForItem(
        user,
        workspaceJid,
        result.item,
      );
      if (conflictReport) {
        return c.json({ ...result, conflictReport });
      }
    }
    return c.json(result);
  } catch (error) {
    return serviceError(c, error);
  }
});

memoryRoutes.get('/workspaces/:workspaceJid/items', (c) => {
  const parsed = WorkspaceMemoryListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    return c.json(
      listWorkspaceMemory({
        actor: actor(user),
        workspaceJid: c.req.param('workspaceJid'),
        status: parsed.data.status,
        kind: parsed.data.kind,
        limit: parsed.data.limit,
        cursor: parsed.data.cursor,
      }),
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

memoryRoutes.post('/workspaces/:workspaceJid/items', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = WorkspaceMemoryCreateSchema.safeParse(body);
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    const workspaceJid = c.req.param('workspaceJid');
    const { checkConflicts, autoSupersede, ...createPayload } = parsed.data;
    let conflictReport: MemoryConflictReport | undefined;
    let effectiveStatus = createPayload.status;

    if (checkConflicts && (!effectiveStatus || effectiveStatus === 'active')) {
      conflictReport = await detectMemorySemanticConflict({
        actor: actor(user),
        workspaceJid,
        kind: createPayload.kind,
        title: createPayload.title,
        content: createPayload.content,
        canonicalKey: createPayload.canonicalKey,
      });
      if (conflictReport.relation === 'duplicate' && conflictReport.target) {
        const existing = getWorkspaceMemory({
          actor: actor(user),
          workspaceJid,
          itemId: conflictReport.target.id,
        });
        return c.json(
          {
            ...existing,
            replayed: true,
            conflictReport,
          },
          200,
        );
      }
      if (conflictReport.relation === 'conflict') {
        effectiveStatus = 'conflicted';
      } else if (
        conflictReport.relation === 'supersede' &&
        autoSupersede !== false &&
        conflictReport.target
      ) {
        try {
          updateWorkspaceMemory({
            actor: actor(user),
            workspaceJid,
            itemId: conflictReport.target.id,
            expectedRevision: conflictReport.target.revision,
            sourceType: 'web_user',
            provenance: createPayload.provenance,
            status: 'superseded',
          });
        } catch {
          // If the old item changed concurrently, mark the new item conflicted instead.
          effectiveStatus = 'conflicted';
          conflictReport = {
            ...conflictReport,
            relation: 'conflict',
          };
        }
      }
    }

    const result = createWorkspaceMemory({
      actor: actor(user),
      workspaceJid,
      sourceType: 'web_user',
      ...createPayload,
      ...(effectiveStatus ? { status: effectiveStatus } : {}),
    });
    return c.json(
      {
        ...result,
        ...(conflictReport ? { conflictReport } : {}),
      },
      result.replayed ? 200 : 201,
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

memoryRoutes.post(
  '/workspaces/:workspaceJid/items/:itemId/resolve',
  async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = WorkspaceMemoryResolveConflictSchema.safeParse(body);
    if (!parsed.success) return validationError(c, parsed.error.format());
    try {
      const user = c.get('user') as AuthUser;
      const workspaceJid = c.req.param('workspaceJid');
      const itemId = c.req.param('itemId');
      const {
        action,
        expectedRevision,
        supersedeItemId,
        supersedeExpectedRevision,
        provenance,
      } = parsed.data;
      let targetId = supersedeItemId;
      let targetExpectedRevision = supersedeExpectedRevision;
      if (action === 'keep_new' && (!targetId || !targetExpectedRevision)) {
        const current = getWorkspaceMemory({
          actor: actor(user),
          workspaceJid,
          itemId,
        });
        const detected = await resolveConflictReportForItem(
          user,
          workspaceJid,
          current.item,
        );
        if (detected?.target && detected.target.id !== itemId) {
          targetId = detected.target.id;
          targetExpectedRevision = detected.target.revision;
        }
      }

      let supersededItem: ReturnType<typeof updateWorkspaceMemory>['item'] | undefined;
      if (
        action === 'keep_new' &&
        targetId &&
        targetExpectedRevision &&
        targetId !== itemId
      ) {
        const supersededResult = updateWorkspaceMemory({
          actor: actor(user),
          workspaceJid,
          itemId: targetId,
          expectedRevision: targetExpectedRevision,
          sourceType: 'web_user',
          provenance,
          status: 'superseded',
        });
        supersededItem = supersededResult.item;
      }
      const nextStatus = action === 'keep_old' ? 'superseded' : 'active';
      const result = updateWorkspaceMemory({
        actor: actor(user),
        workspaceJid,
        itemId,
        expectedRevision,
        sourceType: 'web_user',
        provenance,
        status: nextStatus,
      });
      return c.json({
        ...result,
        ...(supersededItem ? { supersededItem } : {}),
      });
    } catch (error) {
      return serviceError(c, error);
    }
  },
);

memoryRoutes.patch('/workspaces/:workspaceJid/items/:itemId', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = WorkspaceMemoryPatchSchema.safeParse(body);
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    return c.json(
      updateWorkspaceMemory({
        actor: actor(user),
        workspaceJid: c.req.param('workspaceJid'),
        itemId: c.req.param('itemId'),
        sourceType: 'web_user',
        ...parsed.data,
      }),
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

memoryRoutes.delete('/workspaces/:workspaceJid/items/:itemId', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = WorkspaceMemoryForgetSchema.safeParse(body);
  if (!parsed.success) return validationError(c, parsed.error.format());
  try {
    const user = c.get('user') as AuthUser;
    return c.json(
      forgetWorkspaceMemory({
        actor: actor(user),
        workspaceJid: c.req.param('workspaceJid'),
        itemId: c.req.param('itemId'),
        sourceType: 'web_user',
        ...parsed.data,
      }),
    );
  } catch (error) {
    return serviceError(c, error);
  }
});

const legacyMemoryGone = (c: Context) =>
  c.json(
    {
      error: 'legacy_memory_api_retired',
      message:
        'Path-based global/date memory is archived. Use Workspace Memory v2.',
    },
    410,
  );

// Path-based endpoints are intentionally retired rather than left as a second
// writable truth. Legacy files stay untouched on disk for explicit offline
// export/migration, but runtime and Web cannot read or mutate them through HTTP.
memoryRoutes.all('/sources', authMiddleware, legacyMemoryGone);
memoryRoutes.all('/search', authMiddleware, legacyMemoryGone);
memoryRoutes.all('/file', authMiddleware, legacyMemoryGone);
memoryRoutes.all('/global', authMiddleware, legacyMemoryGone);

export default memoryRoutes;
