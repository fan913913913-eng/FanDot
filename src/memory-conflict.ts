import {
  contentText,
  type Context,
} from '@earendil-works/pi-ai';
import {
  createModels,
  createProvider,
} from '@earendil-works/pi-ai/models';
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy';
import { anthropicMessagesApi } from '@earendil-works/pi-ai/api/anthropic-messages.lazy';
import {
  getAgentProfileForWorkspace,
  getRegisteredGroup,
} from './db.js';
import { logger } from './logger.js';
import {
  listWorkspaceMemory,
  type WorkspaceMemoryActor,
} from './memory-service.js';
import type {
  WorkspaceMemoryItem,
  WorkspaceMemoryKind,
} from './memory-store.js';
import {
  getDefaultProviderId,
  resolveProviderById,
} from './runtime-config.js';

export type MemoryConflictRelation =
  | 'unrelated'
  | 'duplicate'
  | 'supersede'
  | 'conflict';

export interface MemoryConflictReport {
  relation: MemoryConflictRelation;
  target: {
    id: string;
    title: string | null;
    content: string;
    revision: number;
    kind: WorkspaceMemoryKind;
  } | null;
  reason: string | null;
  judgedBy: 'none' | 'llm' | 'rule';
}

const WEEKDAY_RE = /周[一二三四五六日天]|星期[一二三四五六日天]/g;
const TIME_RE = /\b\d{1,2}[:：]\d{2}\b|\d{1,2}\s*点(?:半|\d{1,2}分)?/g;
const DURATION_RE = /\d+(?:\.\d+)?\s*(?:分钟|小时|个小时|天|周|个月|年|%|元|美元)/g;
const NEGATION_RE =
  /不要|不再|取消|禁止|不能|不可|不许|讨厌|不喜欢|不喝|不吃|改到|改为|换成|调整为|只需要|只需|照常/;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, ' ')
    .trim();
}

function extractBigramsAndTokens(raw: string): Set<string> {
  const out = new Set<string>();
  const normalized = normalizeText(raw);
  if (!normalized) return out;

  // ASCII words / numbers
  const asciiMatches = normalized.match(/[a-z0-9_]+/g) ?? [];
  for (const token of asciiMatches) {
    if (token.length >= 2) out.add(token);
  }

  // CJK character bigrams
  const cjkChunks = normalized.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const chunk of cjkChunks) {
    if (chunk.length === 1) {
      out.add(chunk);
    } else {
      for (let i = 0; i < chunk.length - 1; i++) {
        out.add(chunk.slice(i, i + 2));
      }
    }
  }
  return out;
}

function diceSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const token of a) {
    if (b.has(token)) overlap++;
  }
  return (2 * overlap) / (a.size + b.size);
}

/**
 * Stage 1: Fast local candidate selection (0 tokens, <2ms).
 */
export function selectMemoryConflictCandidates(input: {
  actor: WorkspaceMemoryActor;
  workspaceJid: string;
  title?: string | null;
  content: string;
  canonicalKey?: string | null;
  excludeItemId?: string;
  maxCandidates?: number;
}): Array<{ item: WorkspaceMemoryItem; score: number; exactKey: boolean }> {
  const maxCandidates = input.maxCandidates ?? 5;
  const active = listWorkspaceMemory({
    actor: input.actor,
    workspaceJid: input.workspaceJid,
    status: 'active',
    limit: 60,
  }).items.filter((item) => item.id !== input.excludeItemId);

  if (active.length === 0) return [];

  const queryTokens = extractBigramsAndTokens(
    `${input.title ?? ''} ${input.content}`,
  );
  const queryKey = input.canonicalKey?.trim() || null;

  const scored = active.map((item) => {
    const exactKey =
      Boolean(queryKey) &&
      Boolean(item.canonicalKey) &&
      item.canonicalKey === queryKey;
    const itemTokens = extractBigramsAndTokens(
      `${item.title ?? ''} ${item.content}`,
    );
    const sim = diceSimilarity(queryTokens, itemTokens);
    return {
      item,
      score: exactKey ? 1 + sim : sim,
      exactKey,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // For compact personal workspaces (<= 8 active memories), let Stage 2 inspect
  // up to maxCandidates even when lexical overlap is low (catches synonyms like
  // "早睡" vs "凌晨两点才睡").
  if (active.length <= 8) {
    return scored.slice(0, maxCandidates);
  }

  return scored
    .filter((entry) => entry.exactKey || entry.score >= 0.08)
    .slice(0, maxCandidates);
}

function hasQuantitativeOrPolarityConflict(
  oldText: string,
  newText: string,
): boolean {
  const oldTimes = new Set(oldText.match(TIME_RE) ?? []);
  const newTimes = new Set(newText.match(TIME_RE) ?? []);
  const oldDays = new Set(oldText.match(WEEKDAY_RE) ?? []);
  const newDays = new Set(newText.match(WEEKDAY_RE) ?? []);
  const sharesDay = [...oldDays].some((d) => newDays.has(d));
  const timeChanged =
    oldTimes.size > 0 &&
    newTimes.size > 0 &&
    [...newTimes].some((t) => !oldTimes.has(t));

  const oldDurations = new Set(
    (oldText.match(DURATION_RE) ?? []).map((s) => s.replace(/\s+/g, '')),
  );
  const newDurations = new Set(
    (newText.match(DURATION_RE) ?? []).map((s) => s.replace(/\s+/g, '')),
  );
  const durationChanged =
    oldDurations.size > 0 &&
    newDurations.size > 0 &&
    [...newDurations].some((d) => !oldDurations.has(d));

  const polarityFlip = NEGATION_RE.test(newText) !== NEGATION_RE.test(oldText);
  return (sharesDay && timeChanged) || durationChanged || polarityFlip;
}

function fastExactDuplicateCheck(
  newTitle: string | null | undefined,
  newContent: string,
  candidates: Array<{
    item: WorkspaceMemoryItem;
    score: number;
    exactKey: boolean;
  }>,
): MemoryConflictReport | null {
  const newContentNorm = normalizeText(newContent);
  const newFullNorm = normalizeText(`${newTitle ?? ''} ${newContent}`);
  for (const entry of candidates) {
    const oldContentNorm = normalizeText(entry.item.content);
    const oldFullNorm = normalizeText(
      `${entry.item.title ?? ''} ${entry.item.content}`,
    );
    const exactMatch =
      (newContentNorm.length >= 4 && oldContentNorm === newContentNorm) ||
      (newFullNorm.length >= 4 && oldFullNorm === newFullNorm);
    const nearDuplicate =
      !entry.exactKey &&
      entry.score >= 0.78 &&
      !hasQuantitativeOrPolarityConflict(entry.item.content, newContent);
    if (exactMatch || nearDuplicate) {
      return {
        relation: 'duplicate',
        target: {
          id: entry.item.id,
          title: entry.item.title,
          content: entry.item.content,
          revision: entry.item.revision,
          kind: entry.item.kind,
        },
        reason: '与已有生效记忆内容重复（跨类别亦自动去重）',
        judgedBy: 'rule',
      };
    }
  }
  return null;
}

function fallbackRuleJudgment(
  newText: string,
  candidates: Array<{
    item: WorkspaceMemoryItem;
    score: number;
    exactKey: boolean;
  }>,
): MemoryConflictReport {
  const top = candidates[0];
  if (!top) {
    return { relation: 'unrelated', target: null, reason: null, judgedBy: 'none' };
  }
  const target = {
    id: top.item.id,
    title: top.item.title,
    content: top.item.content,
    revision: top.item.revision,
    kind: top.item.kind,
  };
  const oldNorm = normalizeText(`${top.item.title ?? ''} ${top.item.content}`);
  const newNorm = normalizeText(newText);

  if (
    oldNorm === newNorm ||
    (!top.exactKey &&
      top.score >= 0.78 &&
      !hasQuantitativeOrPolarityConflict(top.item.content, newText))
  ) {
    return {
      relation: 'duplicate',
      target,
      reason: '与已有生效记忆内容高度重复',
      judgedBy: 'rule',
    };
  }
  if (top.exactKey) {
    return {
      relation: 'conflict',
      target,
      reason: '与已有同主题记忆内容不一致，待确认',
      judgedBy: 'rule',
    };
  }

  if (
    top.score >= 0.16 &&
    hasQuantitativeOrPolarityConflict(top.item.content, newText)
  ) {
    return {
      relation: 'conflict',
      target,
      reason: '与已有生效记忆存在时间、时长或规则冲突，待确认',
      judgedBy: 'rule',
    };
  }
  return { relation: 'unrelated', target: null, reason: null, judgedBy: 'rule' };
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function callLightweightJudgeModel(
  workspaceJid: string,
  prompt: string,
): Promise<string | null> {
  const workspace = getRegisteredGroup(workspaceJid);
  const profile = workspace?.created_by
    ? getAgentProfileForWorkspace(workspace.folder, workspace.created_by)
    : undefined;
  const providerId = profile?.model_config_id ?? getDefaultProviderId();
  if (!providerId) return null;

  let resolved;
  try {
    resolved = resolveProviderById(providerId, {
      required: true,
      requireEnabled: true,
    });
  } catch {
    return null;
  }

  const { config, customEnv } = resolved;
  const api = customEnv.MINICLAW_MODEL_API ?? 'anthropic-messages';
  if (!['openai-completions', 'anthropic-messages'].includes(api)) return null;
  const modelId = config.anthropicModel?.trim();
  const apiKey = config.anthropicApiKey || config.anthropicAuthToken;
  const baseUrl = config.anthropicBaseUrl || 'https://api.anthropic.com';
  if (!modelId || !apiKey) return null;

  const lowerBaseUrl = baseUrl.toLowerCase();
  const isDeepSeekEndpoint = lowerBaseUrl.includes('deepseek.com');
  const isZaiEndpoint =
    lowerBaseUrl.includes('api.z.ai') ||
    lowerBaseUrl.includes('open.bigmodel.cn');
  const isDashScopeEndpoint =
    lowerBaseUrl.includes('dashscope') ||
    lowerBaseUrl.includes('aliyuncs.com');
  const supportsExplicitThinkingOff =
    api === 'openai-completions' &&
    (isDeepSeekEndpoint || isZaiEndpoint || isDashScopeEndpoint);
  const openAICompat = supportsExplicitThinkingOff
    ? {
        requiresReasoningContentOnAssistantMessages: false,
        ...(isDashScopeEndpoint ? { thinkingFormat: 'qwen' as const } : {}),
      }
    : undefined;

  const id = 'memory-conflict-judge';
  const common = {
    id: modelId,
    name: modelId,
    provider: id,
    baseUrl,
    reasoning: supportsExplicitThinkingOff || api === 'anthropic-messages',
    input: ['text'] as ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 512,
  };
  const auth = {
    apiKey: {
      name: 'Memory conflict judge provider',
      resolve: async () => ({
        auth: { apiKey },
        source: 'MiniClaw provider configuration',
      }),
    },
  };
  const models = createModels();
  if (api === 'openai-completions') {
    models.setProvider(
      createProvider({
        id,
        name: 'Memory conflict judge',
        baseUrl,
        auth,
        models: [
          {
            ...common,
            api: 'openai-completions',
            ...(openAICompat ? { compat: openAICompat } : {}),
          },
        ],
        api: openAICompletionsApi(),
      }),
    );
  } else {
    models.setProvider(
      createProvider({
        id,
        name: 'Memory conflict judge',
        baseUrl,
        auth,
        models: [{ ...common, api: 'anthropic-messages' }],
        api: anthropicMessagesApi(),
      }),
    );
  }

  const resolvedModel = models.getModel(id, modelId);
  if (!resolvedModel) return null;

  const context: Context = {
    systemPrompt:
      '你是严格的记忆语义冲突裁判器。只输出合法 JSON，不要输出任何额外解释或 markdown。',
    messages: [{ role: 'user', content: prompt, timestamp: Date.now() }],
  };
  const reply = await models.completeSimple(resolvedModel, context, {
    maxTokens: 512,
    temperature: 0,
    signal: AbortSignal.timeout(12_000),
  });
  if (reply.stopReason === 'error') {
    logger.warn(
      { workspaceJid, error: reply.errorMessage },
      'Memory conflict judge model returned error',
    );
    return null;
  }
  const text = contentText(reply.content).trim();
  return text || null;
}

/**
 * Stage 2: Semantic conflict judgment combining fast local candidate recall
 * with lightweight LLM judgment (and automatic deterministic rule fallback).
 */
export async function detectMemorySemanticConflict(input: {
  actor: WorkspaceMemoryActor;
  workspaceJid: string;
  kind: WorkspaceMemoryKind;
  title?: string | null;
  content: string;
  canonicalKey?: string | null;
  excludeItemId?: string;
}): Promise<MemoryConflictReport> {
  const candidates = selectMemoryConflictCandidates(input);
  if (candidates.length === 0) {
    return { relation: 'unrelated', target: null, reason: null, judgedBy: 'none' };
  }

  const exactDup = fastExactDuplicateCheck(
    input.title,
    input.content,
    candidates,
  );
  if (exactDup) {
    return exactDup;
  }

  const newSummary = `标题:${input.title?.trim() || '无'} | 内容:${input.content.trim()}`;
  const candidateLines = candidates
    .map(
      ({ item }, idx) =>
        `${idx + 1}. id=${item.id} | 标题=${item.title ?? '无'} | 内容=${item.content.slice(0, 400)}`,
    )
    .join('\n');

  const prompt = [
    '判断「新记忆」与下方「已有记忆列表」之间是否存在重复、明确更新取代、或语义冲突。',
    '重要原则：忽略类别差异（即便一条曾标成事实、另一条标成决策），只看语义内容本身！',
    '分类定义（请严格按以下优先级判断）：',
    '1. conflict：新记忆与某条已有记忆存在【实质性矛盾】（例如同一个时间段规则冲突如“周四14:00-15:00固定组会”vs“周四14:30-15:30可照常排面试”、准备时长从60分钟变成15分钟、偏好完全相反如早起vs熬夜）。即使新记忆里带有“以后”“长期规则”“记住”等字眼，只要没有明确点名作废旧规则，都必须判为 conflict，交由用户确认裁决！',
    '2. duplicate：核心事实/规则/时间/要求与某条已有记忆本质一致或完全包含（即便措辞、标题、排版、标点或详略不同，只要没有实质性矛盾，必须判为 duplicate，绝不能判为 unrelated 或 conflict）。',
    '3. supersede：仅当新记忆明确点名要撤销/修改某条旧规则时（例如“取消之前60分钟准备的规定，改成15分钟”“把原来周四的组会改到周五”）。',
    '4. unrelated：补充全新的、与已有条目不重复也不矛盾的信息，可以并存。',
    '',
    `新记忆：${newSummary}`,
    '',
    '已有记忆列表：',
    candidateLines,
    '',
    '严格只返回如下 JSON：',
    '{"relation":"unrelated|duplicate|supersede|conflict","target_id":"命中的旧记忆id或null","reason":"不超过36字的中文原因"}',
  ].join('\n');

  try {
    const raw = await callLightweightJudgeModel(input.workspaceJid, prompt);
    if (raw) {
      const parsed = extractJsonObject(raw);
      const relation = parsed?.relation;
      if (
        relation === 'unrelated' ||
        relation === 'duplicate' ||
        relation === 'supersede' ||
        relation === 'conflict'
      ) {
        const targetId =
          typeof parsed?.target_id === 'string' ? parsed.target_id.trim() : null;
        const matched = targetId
          ? candidates.find((c) => c.item.id === targetId)?.item
          : undefined;
        const reason =
          typeof parsed?.reason === 'string' && parsed.reason.trim()
            ? parsed.reason.trim().slice(0, 80)
            : null;
        if (relation === 'unrelated' || !matched) {
          return {
            relation: 'unrelated',
            target: null,
            reason,
            judgedBy: 'llm',
          };
        }
        return {
          relation,
          target: {
            id: matched.id,
            title: matched.title,
            content: matched.content,
            revision: matched.revision,
            kind: matched.kind,
          },
          reason,
          judgedBy: 'llm',
        };
      }
    }
  } catch (error) {
    logger.warn(
      {
        workspaceJid: input.workspaceJid,
        err: error instanceof Error ? error.message : String(error),
      },
      'LLM memory conflict check failed; falling back to local rules',
    );
  }

  return fallbackRuleJudgment(
    `${input.title ?? ''} ${input.content}`,
    candidates,
  );
}
