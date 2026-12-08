import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Variables } from '../web-context.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  createUserSuggestion,
  deleteUserSuggestion,
  listUserSuggestions,
  updateUserSuggestionStatus,
  type UserSuggestionCategory,
  type UserSuggestionStatus,
} from '../db.js';

const suggestionsRoutes = new Hono<{ Variables: Variables }>();

const CreateSuggestionSchema = z.object({
  category: z.enum(['ux', 'feature', 'bug', 'general']).default('ux'),
  content: z
    .string()
    .trim()
    .min(1, '请写下您的建议')
    .max(2000, '建议内容请控制在 2000 字以内'),
  contact: z
    .string()
    .trim()
    .max(200, '联系方式请控制在 200 字以内')
    .optional()
    .default(''),
});

const PatchSuggestionSchema = z.object({
  status: z.enum(['new', 'read', 'resolved']),
});

/**
 * Any authenticated user (including guests / members) can submit a product suggestion.
 */
suggestionsRoutes.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  const body = await c.req.json().catch(() => null);
  const parsed = CreateSuggestionSchema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message || '请填写有效的建议内容';
    return c.json({ error: firstMessage }, 400);
  }

  const record = createUserSuggestion({
    id: `sug_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
    user_id: user.id,
    username: user.username,
    display_name: user.display_name || user.username,
    category: parsed.data.category as UserSuggestionCategory,
    content: parsed.data.content,
    contact: parsed.data.contact,
    created_at: new Date().toISOString(),
  });

  return c.json({ suggestion: record }, 201);
});

/**
 * Strictly admin-only: list all submitted suggestions.
 */
suggestionsRoutes.get('/', authMiddleware, (c) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    return c.json({ error: '仅管理员可查看用户建议' }, 403);
  }
  const limitParam = Number(c.req.query('limit') || 200);
  const limit = Number.isFinite(limitParam) ? limitParam : 200;
  const suggestions = listUserSuggestions(limit);
  return c.json({ suggestions });
});

/**
 * Strictly admin-only: update suggestion status (new / read / resolved).
 */
suggestionsRoutes.patch('/:id', authMiddleware, async (c) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    return c.json({ error: '仅管理员可操作用户建议' }, 403);
  }
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => null);
  const parsed = PatchSuggestionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: '无效的状态值' }, 400);
  }
  const updated = updateUserSuggestionStatus(
    id,
    parsed.data.status as UserSuggestionStatus,
  );
  if (!updated) {
    return c.json({ error: '建议不存在' }, 404);
  }
  return c.json({ ok: true, id, status: parsed.data.status });
});

/**
 * Strictly admin-only: delete a suggestion.
 */
suggestionsRoutes.delete('/:id', authMiddleware, (c) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    return c.json({ error: '仅管理员可删除用户建议' }, 403);
  }
  const id = c.req.param('id');
  const deleted = deleteUserSuggestion(id);
  if (!deleted) {
    return c.json({ error: '建议不存在' }, 404);
  }
  return c.json({ ok: true, id });
});

export default suggestionsRoutes;
