import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';
import {
  DEFAULT_INTERACTION_MODE,
  normalizeInteractionMode,
  shouldShowStreamingPartialText,
} from '../web/src/lib/interaction-mode';

const root = process.cwd();
const read = (relativePath: string) =>
  fs.readFileSync(path.join(root, relativePath), 'utf8');

describe('frontend workspace interaction mode contract', () => {
  test('normalizes current, missing, and legacy values', () => {
    expect(DEFAULT_INTERACTION_MODE).toBe('assistant');
    expect(normalizeInteractionMode(undefined)).toBe('assistant');
    expect(normalizeInteractionMode(null)).toBe('assistant');
    expect(normalizeInteractionMode('legacy')).toBe('assistant');
    expect(normalizeInteractionMode('assistant')).toBe('assistant');
    expect(normalizeInteractionMode('proactive')).toBe('proactive');
    expect(normalizeInteractionMode('persona')).toBe('proactive');
  });

  test('creates workspaces in Assistant mode without exposing a mode picker', () => {
    const store = read('web/src/stores/chat.ts');
    const createDialog = read(
      'web/src/components/chat/CreateContainerDialog.tsx',
    );

    expect(store).toContain('body.interaction_mode = normalizeInteractionMode');
    expect(createDialog).not.toContain('interaction_mode');
    expect(createDialog).not.toContain('主动模式');
    expect(
      fs.existsSync(
        path.join(root, 'web/src/components/chat/InteractionModeSelector.tsx'),
      ),
    ).toBe(false);
    expect(
      fs.existsSync(
        path.join(
          root,
          'web/src/components/chat/WorkspaceInteractionModeDialog.tsx',
        ),
      ),
    ).toBe(false);
  });

  test('keeps proactive mode out of the workspace UI', () => {
    const chatView = read('web/src/components/chat/ChatView.tsx');
    const messageList = read('web/src/components/chat/MessageList.tsx');

    expect(chatView).not.toContain('主动');
    expect(chatView).not.toContain('<WorkspaceInteractionModeDialog');
    expect(messageList).not.toContain('主动');
  });

  test('never presents uncommitted partial text in proactive mode', () => {
    expect(shouldShowStreamingPartialText('assistant')).toBe(true);
    expect(shouldShowStreamingPartialText('proactive')).toBe(false);

    const streamingDisplay = read(
      'web/src/components/chat/StreamingDisplay.tsx',
    );
    const messageList = read('web/src/components/chat/MessageList.tsx');

    expect(streamingDisplay).toContain(
      'showPartialText && streaming.partialText',
    );
    expect(streamingDisplay).toContain(
      "effectiveInteractionMode === 'proactive'",
    );
    expect(streamingDisplay).toContain('<span>正在处理…</span>');
    expect(streamingDisplay).toContain('role="status"');
    expect(streamingDisplay).toContain('aria-live="polite"');
    expect(streamingDisplay).toContain('hasActiveRun');
    expect(streamingDisplay).toContain(
      "runtimeAgentKind === 'spawn' ? 'assistant' : interactionMode",
    );
    expect(messageList).toContain('interactionMode={interactionMode}');
  });

  test('re-evaluates workspace read state when the active conversation changes', () => {
    const chatView = read('web/src/components/chat/ChatView.tsx');
    const store = read('web/src/stores/chat.ts');

    expect(chatView).toContain('}, [activeAgentTab, groupJid, markChatRead]);');
    expect(store).toContain('s.currentGroup === jid && s.unreadReplies[jid]');
    expect(store).toContain('delete nextUnreadReplies[jid]');
    expect(store).toContain('unreadReplies: nextUnreadReplies');
  });
});
