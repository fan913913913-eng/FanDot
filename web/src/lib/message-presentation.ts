import type { Message } from '../stores/chat';

const LEGACY_INTERRUPTED_SUFFIX = /\n\n---\n\*⚠️ 已中断\*\s*$/;
const LEGACY_STOPPED_SUFFIX = /(?:^|\n\n)---\n\*已停止\*\s*$/;
const LEGACY_HELD_PREFIX =
  /^[\s\S]*?>\s*⏳\s*\d+\s*个后台任务运行中，完成后将继续汇总\s*\n\n---\s*\n\n/u;
const REDUNDANT_COMPLETION_PREAMBLE =
  /^(?:(?:分析|任务|工作流|处理).{0,24}完成|已完成)[^\n]{0,240}\s*\n\n---\s*\n\n(?=#\s)/u;
const BACKGROUND_RUNNING_MARKER =
  />\s*⏳\s*\d+\s*个后台任务运行中，完成后将继续汇总\s*$/u;

export interface PresentedGoalStep {
  objective: string;
  nextAction: string;
  completionCriteria: string[];
  budgetRemainingRuns?: number;
  previousResultsCount: number;
}

/**
 * Parse internal scheduler `personal_goal_step` JSON prompts into structured
 * human-readable fields so users never see raw protocol metadata in chat.
 */
export function parsePersonalGoalStepMessage(
  content: string,
): PresentedGoalStep | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith('{') || !trimmed.includes('"personal_goal_step"')) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed) as {
      kind?: unknown;
      context?: {
        objective?: unknown;
        next_action?: unknown;
        completion_criteria?: unknown;
        budget_remaining_runs?: unknown;
        previous_results?: unknown;
      };
    };
    if (parsed?.kind !== 'personal_goal_step' || !parsed.context) {
      return null;
    }
    const ctx = parsed.context;
    const objective =
      typeof ctx.objective === 'string' ? ctx.objective.trim() : '';
    if (!objective) return null;
    const nextAction =
      typeof ctx.next_action === 'string' ? ctx.next_action.trim() : '';
    const completionCriteria = Array.isArray(ctx.completion_criteria)
      ? ctx.completion_criteria
          .filter(
            (item): item is string =>
              typeof item === 'string' && item.trim().length > 0,
          )
          .map((item) =>
            item.startsWith('artifact_contains:')
              ? `成果应包含：${item.slice('artifact_contains:'.length)}`
              : item.trim(),
          )
      : [];
    const budgetRemainingRuns =
      typeof ctx.budget_remaining_runs === 'number' &&
      Number.isFinite(ctx.budget_remaining_runs)
        ? ctx.budget_remaining_runs
        : undefined;
    const previousResultsCount = Array.isArray(ctx.previous_results)
      ? ctx.previous_results.length
      : 0;
    return {
      objective,
      nextAction,
      completionCriteria,
      budgetRemainingRuns,
      previousResultsCount,
    };
  } catch {
    return null;
  }
}

/** The live Workflow card replaces this temporary prose acknowledgement. */
export function isHeldBackgroundAcknowledgement(content: string): boolean {
  return BACKGROUND_RUNNING_MARKER.test(content.trimEnd());
}

/**
 * Older intentional stops and steers were persisted with a warning footer.
 * Present those normal user-directed transitions without failure styling,
 * while retaining warnings for genuine error/crash recovery rows.
 */
export function getPresentedMessageContent(
  message: Pick<Message, 'content' | 'source_kind' | 'finalization_reason'>,
): string {
  const goalStep = parsePersonalGoalStepMessage(message.content);
  if (goalStep) {
    const lines = [
      `目标推进 · 第 ${goalStep.previousResultsCount + 1} 轮`,
      `目标：${goalStep.objective}`,
    ];
    if (goalStep.nextAction) {
      lines.push(`本轮行动：${goalStep.nextAction}`);
    }
    if (goalStep.completionCriteria.length > 0) {
      lines.push(
        '完成条件：',
        ...goalStep.completionCriteria.map((c, i) => `${i + 1}. ${c}`),
      );
    }
    return lines.join('\n');
  }
  const cleanCompletedContent = (content: string) =>
    content
      .replace(LEGACY_HELD_PREFIX, '')
      .replace(REDUNDANT_COMPLETION_PREAMBLE, '');
  if (
    message.source_kind !== 'interrupt_partial' ||
    message.finalization_reason !== 'interrupted'
  ) {
    return cleanCompletedContent(message.content);
  }

  return message.content
    .replace(
      '<summary>💭 Reasoning (已中断)</summary>',
      '<summary>💭 Reasoning</summary>',
    )
    .replace(LEGACY_INTERRUPTED_SUFFIX, '')
    .replace(LEGACY_STOPPED_SUFFIX, '')
    .trimEnd();
}
