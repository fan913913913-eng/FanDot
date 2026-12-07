import {
  contentText,
  type AssistantMessage,
  type Context,
  type Message,
  type UserMessage,
} from '@earendil-works/pi-ai';
import { getMessagesPage } from '../db.js';
import { listProductApprovals } from './approval-store.js';
import type { PersonalGoal } from './goal-store.js';
import { createProductModels } from './product-model.js';
import { requireProductRuntime } from './product-runtime-store.js';

function summarizeGoalStepForModel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return raw;
  try {
    const parsed = JSON.parse(trimmed) as {
      kind?: string;
      context?: {
        objective?: string;
        next_action?: string;
        budget_remaining_runs?: number;
      };
    };
    if (parsed.kind !== 'personal_goal_step') return raw;
    const parts: string[] = ['[系统发起本轮目标推进]'];
    if (parsed.context?.next_action) {
      parts.push(`本轮行动：${parsed.context.next_action}`);
    }
    if (parsed.context?.objective) {
      parts.push(`目标：${parsed.context.objective}`);
    }
    return parts.join('\n');
  } catch {
    return raw;
  }
}

const ZERO_USAGE = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

/**
 * Generates a real LLM reply when the goal owner sends feedback or questions
 * in a managed Goal's dedicated session between scheduled rounds.
 * Pure conversational turn: no tools or side effects execute outside a Scheduler claim.
 */
export async function generateGoalFeedbackReply(params: {
  sessionId: string;
  ownerId: string;
  goal: PersonalGoal;
  agentChatJid: string;
  userMessageId: string;
  userMessage: string;
}): Promise<{ text: string; tokenUsage?: string }> {
  const runtime = requireProductRuntime(params.sessionId, params.ownerId);
  const { models, model, instructions } = createProductModels(runtime, () => {});
  const resolvedModel = models.getModel(model.provider, model.modelId);
  if (!resolvedModel) {
    throw new Error('Configured model is unavailable');
  }

  const completedArtifacts = listProductApprovals(
    params.sessionId,
    params.ownerId,
  )
    .filter((row) => row.state === 'completed' && row.content.trim())
    .slice(-3)
    .map(
      (row, idx) =>
        `【已批准阶段成果 #${idx + 1}】\n${row.content.slice(0, 1200)}${row.content.length > 1200 ? '\n…(已截断)' : ''}`,
    );

  const nextRound = params.goal.budget_used_runs + 1;
  const systemPromptParts = [
    instructions.trim(),
    '---',
    '当前上下文（长期委托轮次间隔沟通）：',
    `目标：${params.goal.objective}`,
    `完成条件：\n${params.goal.completion_criteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,
    `当前进度：已推进 ${params.goal.budget_used_runs}/${params.goal.budget_max_runs} 轮；用户本条消息已自动同步更新为下一轮（第 ${nextRound} 轮）的推进要求，本次沟通不额外消耗执行轮次。`,
    ...(completedArtifacts.length > 0
      ? [`最近已批准的阶段成果：\n${completedArtifacts.join('\n\n')}`]
      : []),
    '回复要求：请直接、自然、精炼地回应用户的反馈或疑问（例如简明解答卡点、确认第 ' +
      nextRound +
      ' 轮将如何结合本次反馈调整节奏与重点），不要编造文件读写或工具执行，不要输出冗长长文；若合适，可在结尾自然提一句“准备好后回到「我的工作」点「继续下一轮」即可按此方案推进第 ' +
      nextRound +
      ' 轮”。',
  ].filter(Boolean);

  const recentRows = getMessagesPage(params.agentChatJid, undefined, 14).reverse();
  const messages: Message[] = [];
  let sawCurrentUserMsg = false;

  for (const row of recentRows) {
    const content = (row.content ?? '').trim();
    if (!content) continue;
    if (row.id === params.userMessageId) sawCurrentUserMsg = true;
    const ts = Date.parse(row.timestamp) || Date.now();
    if (row.is_from_me) {
      const assistantMessage: AssistantMessage = {
        role: 'assistant',
        content: [{ type: 'text', text: content }],
        api: resolvedModel.api,
        provider: resolvedModel.provider,
        model: resolvedModel.id,
        usage: ZERO_USAGE,
        stopReason: 'stop',
        timestamp: ts,
      };
      messages.push(assistantMessage);
    } else {
      const userMessage: UserMessage = {
        role: 'user',
        content: summarizeGoalStepForModel(content),
        timestamp: ts,
      };
      messages.push(userMessage);
    }
  }

  if (!sawCurrentUserMsg) {
    messages.push({
      role: 'user',
      content: params.userMessage,
      timestamp: Date.now(),
    });
  }

  const context: Context = {
    systemPrompt: systemPromptParts.join('\n\n'),
    messages,
  };

  const reply = await models.completeSimple(resolvedModel, context, {
    maxTokens: 1024,
  });

  if (reply.stopReason === 'error') {
    throw new Error(reply.errorMessage || 'Model request failed');
  }

  const text = contentText(reply.content).trim();
  if (!text) {
    throw new Error('Model returned an empty response');
  }

  const tokenUsage =
    reply.usage && (reply.usage.input > 0 || reply.usage.output > 0)
      ? JSON.stringify({
          inputTokens: reply.usage.input,
          outputTokens: reply.usage.output,
          cacheReadInputTokens: reply.usage.cacheRead,
          cacheCreationInputTokens: reply.usage.cacheWrite,
          model: reply.responseModel || resolvedModel.id,
        })
      : undefined;

  return { text, tokenUsage };
}
