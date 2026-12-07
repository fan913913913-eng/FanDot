import type { BotDisplayIdentity } from '../../../../src/personal-agent/team-product-types';
export type MentionBot = { id: string; name: string; bot?: BotDisplayIdentity };
export function mentionQuery(value: string, caret: number) {
  const prefix = value.slice(0, caret),
    match = /(?:^|[\s,，。.!！?？;；:：(（【\[])@([^\s@]*)$/u.exec(prefix);
  return match
    ? { start: caret - match[1].length - 1, end: caret, query: match[1] }
    : null;
}
export function insertMention(value: string, caret: number, bot: MentionBot) {
  const query = mentionQuery(value, caret);
  if (!query) return { value, caret };
  const token = '@' + bot.name + ' ';
  return {
    value: value.slice(0, query.start) + token + value.slice(caret),
    caret: query.start + token.length,
  };
}
export function extractMentionIds(
  value: string,
  ids: string[],
  bots: MentionBot[],
  max = 8,
): string[] {
  const hits: Array<{ id: string; index: number }> = [];
  const sortedBots = [...bots].sort((a, b) => b.name.length - a.name.length);
  for (const bot of sortedBots) {
    if (!bot.name.trim()) continue;
    const escaped = bot.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      '(?:^|[\\s,，。.!！?？;；:：(（【\\[])@' +
        escaped +
        '(?=$|[\\s,，。.!！?？;；:：)）】\\]])',
      'u',
    );
    const match = regex.exec(value);
    if (match) {
      hits.push({ id: bot.id, index: match.index });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  const ordered = hits.map((h) => h.id);
  for (const existing of ids) {
    if (ordered.includes(existing)) continue;
    const bot = bots.find((b) => b.id === existing);
    if (bot && value.includes('@' + bot.name)) {
      ordered.push(existing);
    }
  }
  return [...new Set(ordered)].slice(0, max);
}
export function retainMentions(
  value: string,
  ids: string[],
  bots: MentionBot[],
) {
  return extractMentionIds(value, ids, bots, 8);
}
