import { markdownToPlainText } from './im-utils.js';

export const MAX_AUTO_SESSION_TITLE_CHARS = 12;

const PLACEHOLDER_FALLBACK_RE = /^对话 \d{2}-\d{2} \d{2}:\d{2}$/;

const LEADING_FILLER_PATTERNS: RegExp[] = [
  /^(?:你好|您好|哈喽|嗨|hi|hello)[，,。！!\s]*(?:米饭|小助手|助手|ai)?[，,。！!\s]*(?:我是[^，,。！!\s]{1,8}[，,。！!\s]*)?/i,
  /^(?:请问|麻烦你|麻烦帮我|麻烦|请帮我|请记住我的|请记住|请把|请你|请|帮我|我想让你|我想|我需要|我要|能不能帮我|可以帮我|能否帮我|给我)[，,\s]*/,
];

export function clampSessionTitle(
  raw: string,
  maxChars = MAX_AUTO_SESSION_TITLE_CHARS,
): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const chars = Array.from(cleaned);
  if (chars.length <= maxChars) return cleaned;
  return chars.slice(0, Math.max(1, maxChars - 1)).join('') + '…';
}

/**
 * Extract a concise, human-readable title (max 12 chars) from a user message.
 */
export function buildAutoSessionTitle(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed || trimmed.startsWith('/')) return null;

  let text = markdownToPlainText(trimmed).replace(/\s+/g, ' ').trim();
  if (!text) return null;

  // Strip conversational greetings / polite lead-ins so the topic stands out.
  for (let pass = 0; pass < 2; pass++) {
    for (const pattern of LEADING_FILLER_PATTERNS) {
      const stripped = text.replace(pattern, '').trim();
      if (stripped.length >= 2) {
        text = stripped;
      }
    }
  }

  // Prefer the first sentence/clause when it already carries enough meaning.
  const firstClause = text.split(/[。！？!?\n]/)[0]?.trim() || text;
  const candidate = (firstClause.length >= 4 ? firstClause : text)
    .replace(/^["'「『《【\[(（，,。、：:；;！？!?]+/, '')
    .replace(/["'」』》】\])），,。、：:；;！？!?]+$/, '')
    .trim();

  if (!candidate) return null;
  return clampSessionTitle(candidate, MAX_AUTO_SESSION_TITLE_CHARS);
}

/**
 * Non-generic fallback title when a session is created before any message text exists.
 */
export function buildFallbackSessionTitle(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  return `对话 ${pad(valid.getMonth() + 1)}-${pad(valid.getDate())} ${pad(valid.getHours())}:${pad(valid.getMinutes())}`;
}

export function isPlaceholderSessionTitle(
  name: string | null | undefined,
  titleSource?: string | null,
): boolean {
  if (titleSource === 'auto_pending') return true;
  const trimmed = name?.trim() ?? '';
  if (!trimmed || trimmed === '新对话') return true;
  return PLACEHOLDER_FALLBACK_RE.test(trimmed);
}
