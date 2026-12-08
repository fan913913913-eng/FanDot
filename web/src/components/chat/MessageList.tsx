import { joinsPreviousMessage } from '../../lib/message-grouping';
import type { BotAvatarState } from '../common/BotAvatar';
import { BotIdentityAvatar } from '../common/BotIdentityAvatar';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Message, useChatStore } from '../../stores/chat';
import { MessageBubble } from './MessageBubble';
import { StreamingDisplay } from './StreamingDisplay';
import { SuggestionEntryCard } from './SuggestionDialog';
import { ExperienceCardCallout } from './ExperienceWelcomeDialog';
import { EmojiAvatar } from '../common/EmojiAvatar';
import { ErrorBoundary } from '../common';
import { useNavigate } from 'react-router-dom';
import {
  Loader2,
  ChevronDown,
  AlertTriangle,
  Target,
  Users,
  Clock,
  Brain,
  ShieldCheck,
  Link2,
  ArrowUpRight,
  Compass,
  Check,
} from 'lucide-react';
import { resolveSystemMessage } from '../../lib/system-message-registry';
import {
  getPresentedMessageContent,
  isHeldBackgroundAcknowledgement,
} from '../../lib/message-presentation';
import {
  getMessageDisplayTimestamp,
  orderMessagesForTimeline,
} from '../../lib/message-timeline';
import { resolveAgentDisplayIdentity } from '../../utils/agent-identity';
import { useAuthStore } from '../../stores/auth';
import { useGoalsAvailability } from '../../stores/goals';
import { useQuickBot } from '../agents/QuickBotDialog';
import {
  GUIDED_MISSIONS,
  useGuidedMissionStore,
  type GuidedMissionId,
} from '../../stores/guidedMission';
import type { InteractionMode } from '../../types';

interface MessageListProps {
  messages: Message[];
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  /** Increment to force scroll to bottom (e.g. after sending a message) */
  scrollTrigger?: number;
  /** Current group JID — used to save/restore scroll position across group switches */
  groupJid?: string;
  /** Whether the agent is currently processing */
  isWaiting?: boolean;
  /** If set, this MessageList is showing a sub-agent's messages */
  agentId?: string;
  /** Human-readable name of the active conversation for empty-state clarity */
  contextLabel?: string;
  /** Agent Profile identity for every conversation in this workspace */
  agentName?: string;
  agentProfileId?: string;
  agentAvatarState?: BotAvatarState;
  agentAvatarUrl?: string | null;
  agentAvatarEmoji?: string | null;
  agentAvatarColor?: string | null;
  agentAvatarShape?: string | null;
  interactionMode?: InteractionMode;
  executionMode?: 'host' | 'container';
  connectedChannels?: string[];
  canConfigureChannels?: boolean;
  isDraftSession?: boolean;
  modelName?: string;
  /** Callback to send a message (used for quick prompts in empty state) */
  onSend?: (content: string) => void;
}

type FlatItem =
  | { type: 'date'; content: string }
  | { type: 'divider'; content: string }
  | { type: 'spawn'; content: string }
  | { type: 'error'; content: string }
  | { type: 'message'; content: Message };

// Intl.DateTimeFormat construction is expensive; reuse one instance across all
// rows so flatMessages doesn't re-pay the cost per message on every re-group.
const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

export function MessageList({
  messages,
  loading,
  hasMore,
  onLoadMore,
  scrollTrigger,
  groupJid,
  isWaiting,
  agentId,
  contextLabel,
  agentName,
  agentProfileId,
  agentAvatarState,
  agentAvatarUrl,
  agentAvatarEmoji,
  agentAvatarColor,
  agentAvatarShape,
  interactionMode = 'assistant',
  executionMode,
  connectedChannels,
  canConfigureChannels = false,
  isDraftSession = false,
  modelName,
}: MessageListProps) {
  const navigate = useNavigate();
  const goalsEnabled = useGoalsAvailability((s) => s.enabled);
  const quickBot = useQuickBot();
  const activeMissionId = useGuidedMissionStore((s) => s.activeMissionId);
  const completedMissions = useGuidedMissionStore((s) => s.completedMissions);
  const startMission = useGuidedMissionStore((s) => s.startMission);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [showExperienceCallout, setShowExperienceCallout] = useState(false);
  const thinkingCache = useChatStore((s) => s.thinkingCache ?? {});
  const thinkingDurationCache = useChatStore(
    (s) => s.thinkingDurationCache ?? {},
  );
  const hasWorkflowCard = useChatStore((state) => {
    const current = agentId
      ? state.agentStreaming[agentId]
      : state.streaming[groupJid ?? ''];
    return Object.values(current?.taskStates ?? {}).some(
      (task) => task.taskType === 'local_workflow' && task.workflowRun,
    );
  });
  // Spawn agents: selector returns stable reference (the agents array itself),
  // then useMemo filters for spawn kind. Direct .filter() in selector causes
  // infinite re-render because Zustand sees a new array reference every time.
  const allAgentsForSpawn = useChatStore((s) =>
    groupJid ? s.agents[groupJid] : undefined,
  );
  const spawnAgents = useMemo(
    () =>
      (allAgentsForSpawn ?? []).filter(
        (a) => a.kind === 'spawn' && a.status === 'running',
      ),
    [allAgentsForSpawn],
  );
  const appearance = useAuthStore((state) => state.appearance);
  const agentIdentity = resolveAgentDisplayIdentity({
    agentName,
    avatarUrl: agentAvatarUrl,
    avatarEmoji: agentAvatarEmoji,
    avatarColor: agentAvatarColor,
    mainAvatarUrl: appearance?.aiAvatarUrl,
    mainAvatarEmoji:
      appearance?.aiAvatarMode === 'emoji'
        ? appearance.aiAvatarEmoji
        : undefined,
    mainAvatarColor:
      appearance?.aiAvatarMode === 'emoji'
        ? appearance.aiAvatarColor
        : undefined,
  });
  const timelineMessages = useMemo(
    () => orderMessagesForTimeline(messages),
    [messages],
  );
  const parentRef = useRef<HTMLDivElement>(null);
  const scrollStateRef = useRef({ autoScroll: true });
  const [autoScroll, setAutoScroll] = useState(true);
  const prevMessageCount = useRef(timelineMessages.length);
  // Window during which the scroll handler ignores updates and the streaming
  // RAF skips its catch-up scroll, so a user-initiated smooth scroll can run
  // uninterrupted (≈500ms browser default + 100ms slack).
  const smoothScrollUntilRef = useRef(0);
  const smoothCatchUpTimerRef = useRef<number | null>(null);
  const SMOOTH_SCROLL_LOCK_MS = 600;

  const scheduleSmoothCatchUp = useCallback(() => {
    if (smoothCatchUpTimerRef.current !== null) {
      window.clearTimeout(smoothCatchUpTimerRef.current);
    }
    const delay = Math.max(0, smoothScrollUntilRef.current - Date.now()) + 16;
    smoothCatchUpTimerRef.current = window.setTimeout(() => {
      smoothCatchUpTimerRef.current = null;
      if (!scrollStateRef.current.autoScroll) return;
      const parent = parentRef.current;
      if (!parent) return;
      parent.scrollTo({ top: parent.scrollHeight });
    }, delay);
  }, []);

  useEffect(() => {
    if (agentId || loading || timelineMessages.length > 0 || activeMissionId) {
      return;
    }
    try {
      const fromLogin =
        sessionStorage.getItem('fandot.show_experience_hint') === '1';
      const seenKey = currentUserId
        ? `fandot.experience_welcome_seen:${currentUserId}`
        : null;
      const seenBefore = seenKey ? localStorage.getItem(seenKey) === '1' : true;
      if (fromLogin || (!seenBefore && completedMissions.length === 0)) {
        sessionStorage.removeItem('fandot.show_experience_hint');
        if (seenKey) localStorage.setItem(seenKey, '1');
        setShowExperienceCallout(true);
      }
    } catch {
      /* ignore storage errors */
    }
  }, [
    agentId,
    loading,
    timelineMessages.length,
    activeMissionId,
    currentUserId,
    completedMissions.length,
  ]);

  useEffect(() => {
    return () => {
      if (smoothCatchUpTimerRef.current !== null) {
        window.clearTimeout(smoothCatchUpTimerRef.current);
      }
    };
  }, []);

  // Compute flatMessages (with date headers) before virtualizer
  const flatMessages = useMemo<FlatItem[]>(() => {
    const grouped = timelineMessages.reduce(
      (acc, msg) => {
        const date = DATE_LABEL_FORMATTER.format(
          new Date(getMessageDisplayTimestamp(msg)),
        );
        if (!acc[date]) acc[date] = [];
        acc[date].push(msg);
        return acc;
      },
      {} as Record<string, Message[]>,
    );

    const items: FlatItem[] = [];
    Object.entries(grouped).forEach(([date, msgs]) => {
      items.push({ type: 'date', content: date });
      msgs.forEach((msg) => {
        const messageHasRunningWorkflow = msg.workflow_runs?.some(
          (run) => run.status === 'running',
        );
        if (
          msg.is_from_me &&
          (hasWorkflowCard || messageHasRunningWorkflow) &&
          isHeldBackgroundAcknowledgement(msg.content)
        ) {
          // While the SDK Workflow is live, its structured card is the single
          // source of truth. The acknowledgement is restored automatically if
          // the card disappears because of an interruption or failed restore.
          return;
        }
        if (
          msg.source_kind === 'interrupt_partial' &&
          msg.finalization_reason === 'interrupted' &&
          !getPresentedMessageContent(msg).trim() &&
          !msg.attachments
        ) {
          return;
        }
        if (msg.sender === '__system__') {
          if (msg.content.startsWith('context_overflow:')) {
            items.push({ type: 'message', content: msg });
          } else {
            const resolved = resolveSystemMessage(msg.content);
            items.push({ type: resolved.style, content: resolved.text });
          }
        } else if (!msg.is_from_me && /^\/(sw|spawn)\s+/i.test(msg.content)) {
          // /sw or /spawn commands render as compact spawn-task cards
          items.push({
            type: 'spawn',
            content: msg.content.replace(/^\/(sw|spawn)\s+/i, ''),
          });
        } else {
          items.push({ type: 'message', content: msg });
        }
      });
    });
    return items;
  }, [timelineMessages, hasWorkflowCard]);

  // Chat always starts at bottom — no scroll position restoration.
  // key={...} on <MessageList> guarantees a fresh mount on group/tab switch.
  const virtualizer = useVirtualizer({
    count: flatMessages.length,
    getScrollElement: () => parentRef.current,
    initialOffset: flatMessages.length > 0 ? 99999999 : 0,
    getItemKey: (index) => {
      const item = flatMessages[index];
      if (!item) return index;
      switch (item.type) {
        case 'date':
          return `date-${item.content}`;
        case 'divider':
          return `div-${index}`;
        case 'spawn':
          return `spawn-${index}`;
        case 'error':
          return `err-${index}`;
        case 'message':
          return item.content.id;
      }
    },
    estimateSize: (index) => {
      const item = flatMessages[index];
      if (!item) return 100;
      switch (item.type) {
        case 'date':
          return 48;
        case 'divider':
        case 'spawn':
        case 'error':
          return 56;
        case 'message': {
          const len = item.content.content.length;
          if (item.content.is_from_me) {
            // AI messages often contain markdown tables, code blocks, and
            // structured content that renders much taller than plain text.
            // A low cap causes the virtualizer to miscalculate total height,
            // leading to scroll position oscillation (visible flickering).
            return Math.max(80, Math.ceil(len / 40) * 24 + 80);
          }
          return Math.max(48, Math.min(200, Math.ceil(len / 80) * 24 + 40));
        }
        default:
          return 100;
      }
    },
    overscan: window.innerWidth < 1024 ? 12 : 8,
  });

  // A viewport/keyboard resize is layout, not an intentional scroll into
  // history. Keep a pinned reader at the latest reply after rows remeasure.
  const viewportSize = useRef({ width: 0, height: 0, content: 0 });
  useLayoutEffect(() => {
    const parent = parentRef.current;
    if (!parent) return;
    let frame = 0;
    const resize = () => {
      viewportSize.current = {
        width: parent.clientWidth,
        height: parent.clientHeight,
        content: parent.scrollHeight,
      };
      if (!scrollStateRef.current.autoScroll) return;
      cancelAnimationFrame(frame);
      // Virtual rows can remeasure while scrolling. Defer writes so the
      // ResizeObserver delivery itself never creates a nested resize loop.
      frame = requestAnimationFrame(() => {
        if (!scrollStateRef.current.autoScroll) return;
        parent.scrollTop = parent.scrollHeight;
      });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(parent);
    if (parent.firstElementChild) observer.observe(parent.firstElementChild);
    const dock = parent
      .closest('[data-conversation-canvas]')
      ?.querySelector('[data-composer-dock]');
    if (dock) observer.observe(dock);
    resize();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [virtualizer]);

  // Detect at-bottom (autoScroll) and at-top (loadMore) via the scroll event.
  // Critically, this fires only on actual scroll events — not when scrollHeight
  // grows during streaming with scrollTop unchanged. So content growth never
  // spuriously flips autoScroll off (the failure mode of the IntersectionObserver
  // approach in PR #455). The ref is updated synchronously to avoid races with
  // the streaming RAF catch-up.
  useEffect(() => {
    const parent = parentRef.current;
    if (!parent) return;

    const handleScroll = () => {
      // While a programmatic smooth scroll is animating, ignore intermediate
      // scroll events — they would briefly set autoScroll=false mid-animation
      // and flicker the floating "scroll to bottom" button.
      if (Date.now() < smoothScrollUntilRef.current) return;

      const { scrollTop, scrollHeight, clientHeight } = parent;
      if (
        parent.clientWidth !== viewportSize.current.width ||
        clientHeight !== viewportSize.current.height ||
        scrollHeight !== viewportSize.current.content
      )
        return;
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 10;

      if (scrollStateRef.current.autoScroll !== isAtBottom) {
        scrollStateRef.current.autoScroll = isAtBottom;
        setAutoScroll(isAtBottom);
      }

      if (scrollTop < 100 && hasMore && !loading) {
        onLoadMore();
      }
    };

    parent.addEventListener('scroll', handleScroll);
    return () => parent.removeEventListener('scroll', handleScroll);
  }, [hasMore, loading, onLoadMore, groupJid]);

  // 新消息自动滚到底部
  useEffect(() => {
    if (autoScroll && timelineMessages.length > prevMessageCount.current) {
      requestAnimationFrame(() => {
        const parent = parentRef.current;
        if (!parent) return;
        smoothScrollUntilRef.current = Date.now() + SMOOTH_SCROLL_LOCK_MS;
        parent.scrollTo({ top: parent.scrollHeight, behavior: 'smooth' });
        scheduleSmoothCatchUp();
      });
    }
    prevMessageCount.current = timelineMessages.length;
  }, [timelineMessages.length, autoScroll, scheduleSmoothCatchUp]);

  // 外部触发滚到底部（发送消息后）
  useEffect(() => {
    if (scrollTrigger && scrollTrigger > 0) {
      scrollStateRef.current.autoScroll = true;
      setAutoScroll(true);
      requestAnimationFrame(() => {
        const parent = parentRef.current;
        if (!parent) return;
        smoothScrollUntilRef.current = Date.now() + SMOOTH_SCROLL_LOCK_MS;
        parent.scrollTo({ top: parent.scrollHeight, behavior: 'smooth' });
        scheduleSmoothCatchUp();
      });
    }
  }, [scrollTrigger, scheduleSmoothCatchUp]);

  // Fallback: 消息在挂载后加载（首次页面加载时 store 为空）
  // initialOffset 只在挂载时生效，消息后加载需要手动定位
  const initialScrollDone = useRef(flatMessages.length > 0);
  useLayoutEffect(() => {
    if (!initialScrollDone.current && flatMessages.length > 0) {
      initialScrollDone.current = true;
      prevMessageCount.current = timelineMessages.length;
      virtualizer.scrollToIndex(flatMessages.length - 1, { align: 'end' });
      if (parentRef.current) {
        parentRef.current.scrollTop = parentRef.current.scrollHeight;
      }
      setAutoScroll(true);
      // 4-frame rAF chain (~66ms) to wait for measureElement to complete
      let handle: number;
      const correct = (depth: number) => {
        handle = requestAnimationFrame(() => {
          if (parentRef.current) {
            parentRef.current.scrollTop = parentRef.current.scrollHeight;
          }
          if (depth < 3) correct(depth + 1);
        });
      };
      correct(0);
      return () => cancelAnimationFrame(handle);
    }
  }, [flatMessages.length, virtualizer, timelineMessages.length]);

  // Safety net: initialOffset relies on estimated sizes which may be inaccurate.
  // After mount (or when messages load asynchronously), verify we're actually at
  // the bottom and correct if not. Depends on flatMessages.length so that async
  // message loading triggers a fresh round of corrections.
  useEffect(() => {
    if (flatMessages.length === 0) return;
    const timers: number[] = [];
    for (const delay of [50, 150, 300, 500]) {
      timers.push(
        window.setTimeout(() => {
          const el = parentRef.current;
          if (!el || !scrollStateRef.current.autoScroll) return;
          const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (gap > 100) {
            el.scrollTop = el.scrollHeight;
          }
        }, delay),
      );
    }
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flatMessages.length]);

  // Auto-scroll when streaming content is active. Subscribes directly to the
  // chat store (no React re-render) and schedules a single rAF-coalesced
  // scrollTo per animation frame, regardless of how many text_delta /
  // thinking_delta updates land. This replaces the 100ms setInterval poll
  // (PR #455 era) which competed with smooth scrolls and caused 3-4 visible
  // jumps when the user scrolled to the bottom mid-stream.
  const hasStreaming = useChatStore((s) =>
    agentId ? !!s.agentStreaming[agentId] : !!s.streaming[groupJid ?? ''],
  );
  useEffect(() => {
    if (!hasStreaming) return;

    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        // Yield to any in-progress smooth scroll so we don't snap-interrupt it.
        if (Date.now() < smoothScrollUntilRef.current) {
          scheduleSmoothCatchUp();
          return;
        }
        if (!scrollStateRef.current.autoScroll) return;
        const parent = parentRef.current;
        if (!parent) return;
        parent.scrollTo({ top: parent.scrollHeight });
      });
    };

    const readStreaming = (state: ReturnType<typeof useChatStore.getState>) =>
      agentId ? state.agentStreaming[agentId] : state.streaming[groupJid ?? ''];

    let prevText = readStreaming(useChatStore.getState())?.partialText ?? '';
    let prevThinking =
      readStreaming(useChatStore.getState())?.thinkingText ?? '';

    const unsubscribe = useChatStore.subscribe((state) => {
      const cur = readStreaming(state);
      const curText = cur?.partialText ?? '';
      const curThinking = cur?.thinkingText ?? '';
      if (curText !== prevText || curThinking !== prevThinking) {
        prevText = curText;
        prevThinking = curThinking;
        schedule();
      }
    });

    return () => {
      unsubscribe();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [hasStreaming, agentId, groupJid, scheduleSmoothCatchUp]);

  const scrollToBottom = useCallback(() => {
    scrollStateRef.current.autoScroll = true;
    setAutoScroll(true);
    smoothScrollUntilRef.current = Date.now() + SMOOTH_SCROLL_LOCK_MS;
    const parent = parentRef.current;
    if (!parent) return;
    parent.scrollTo({ top: parent.scrollHeight, behavior: 'smooth' });
    scheduleSmoothCatchUp();
  }, [scheduleSmoothCatchUp]);

  const showScrollToBottom = timelineMessages.length > 0 && !autoScroll;

  return (
    <div className="relative flex-1 min-h-0 overflow-hidden overflow-x-hidden">
      <div
        ref={parentRef}
        data-conversation-timeline
        className="h-full overflow-y-auto overflow-x-hidden pb-6 pt-6"
      >
        <div
          className={`w-full min-w-0 ${timelineMessages.length === 0 && !loading ? 'flex min-h-full flex-col' : ''}`}
        >
          {loading && hasMore && (
            <div className="flex justify-center py-4">
              <Loader2 className="animate-spin text-primary" size={24} />
            </div>
          )}

          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const item = flatMessages[virtualItem.index];
              if (!item) return null;

              if (item.type === 'date') {
                return (
                  <div
                    key={virtualItem.key}
                    ref={virtualizer.measureElement}
                    data-index={virtualItem.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <div className="flex justify-center my-6">
                      <span className="bg-surface px-4 py-1 rounded-full text-xs text-muted-foreground border border-border">
                        {item.content}
                      </span>
                    </div>
                  </div>
                );
              }

              if (item.type === 'divider') {
                return (
                  <div
                    key={virtualItem.key}
                    ref={virtualizer.measureElement}
                    data-index={virtualItem.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <div className="flex items-center gap-3 my-6 px-4">
                      <div className="flex-1 border-t border-amber-300" />
                      <span className="text-xs text-amber-600 whitespace-pre-wrap">
                        {item.content}
                      </span>
                      <div className="flex-1 border-t border-amber-300" />
                    </div>
                  </div>
                );
              }

              if (item.type === 'spawn') {
                return (
                  <div
                    key={virtualItem.key}
                    ref={virtualizer.measureElement}
                    data-index={virtualItem.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <div className="flex items-center gap-2 my-4 px-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-50 dark:bg-violet-950/40 text-xs text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-800">
                        <span>⚡</span>
                        <span className="font-medium">并行任务</span>
                        <span className="text-violet-400 dark:text-violet-500">
                          |
                        </span>
                        <span className="max-w-[400px] truncate">
                          {item.content}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              }

              if (item.type === 'error') {
                return (
                  <div
                    key={virtualItem.key}
                    ref={virtualizer.measureElement}
                    data-index={virtualItem.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                  >
                    <div className="flex items-center gap-3 my-6 px-4">
                      <div className="flex-1 border-t border-red-300" />
                      <span className="text-xs text-red-600 whitespace-pre-wrap flex items-center gap-1">
                        <AlertTriangle size={14} />
                        {item.content}
                      </span>
                      <div className="flex-1 border-t border-red-300" />
                    </div>
                  </div>
                );
              }

              const message = item.content;
              const showTime = false;
              const preceding = flatMessages[virtualItem.index - 1];
              const showAuthor = !joinsPreviousMessage(
                preceding?.type === 'message'
                  ? {
                      author:
                        String(preceding.content.is_from_me) +
                        ':' +
                        preceding.content.sender,
                      timestamp: getMessageDisplayTimestamp(preceding.content),
                    }
                  : undefined,
                {
                  author: String(message.is_from_me) + ':' + message.sender,
                  timestamp: getMessageDisplayTimestamp(message),
                },
              );

              return (
                <div
                  key={virtualItem.key}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  ref={virtualizer.measureElement}
                  data-index={virtualItem.index}
                >
                  <ErrorBoundary>
                    <MessageBubble
                      message={message}
                      showTime={showTime}
                      showAuthor={showAuthor}
                      thinkingContent={thinkingCache[message.id]}
                      thinkingDurationMs={thinkingDurationCache[message.id]}
                      agentName={agentIdentity.name}
                      agentProfileId={agentProfileId}
                      agentAvatarUrl={agentAvatarUrl}
                      agentAvatarEmoji={agentAvatarEmoji}
                      agentAvatarColor={agentAvatarColor}
                      agentAvatarShape={agentAvatarShape}
                      modelName={modelName}
                    />
                  </ErrorBoundary>
                </div>
              );
            })}
          </div>

          {timelineMessages.length === 0 && !loading && (
            <div
              data-hc-empty-state
              className="conversation-greeting flex flex-1 items-center justify-center py-4"
            >
              <div className="w-full space-y-5">
                <div className="flex items-start gap-3.5">
                  {agentProfileId ? (
                    <BotIdentityAvatar
                      bot={{
                        profile_id: agentProfileId,
                        name: agentIdentity.name,
                        avatar_url: agentAvatarUrl,
                        avatar_emoji: agentAvatarEmoji,
                        avatar_color: agentAvatarColor,
                      }}
                      size="xxl"
                      state={agentAvatarState}
                    />
                  ) : (
                    <EmojiAvatar
                      imageUrl={agentIdentity.imageUrl}
                      emoji={agentIdentity.emoji}
                      color={agentIdentity.color}
                      fallbackChar={agentIdentity.fallbackChar}
                      size="md"
                      className="mt-0.5 !h-11 !w-11 shrink-0 !text-lg"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[22px] font-semibold tracking-tight leading-8 text-foreground">
                      {agentId
                        ? contextLabel || '继续对话'
                        : '今天需要我帮您处理什么？'}
                    </h2>
                    <p className="mt-1 max-w-3xl text-[14.5px] leading-6 text-muted-foreground">
                      {agentId && contextLabel
                        ? `“${contextLabel}”使用独立上下文。直接输入您的问题。`
                        : `我是 ${agentIdentity.name}。可直接对话，或交代一项可持续推进、可审批核验的工作。`}
                    </p>
                    {!agentId && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {executionMode && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 font-medium text-foreground/80">
                            <ShieldCheck className="size-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                            宿主机受控执行
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 font-medium text-foreground/80">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                          Assistant 模式
                        </span>
                        {connectedChannels && connectedChannels.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-0.5 font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            已连通 {connectedChannels.join('、')}
                          </span>
                        ) : (
                          canConfigureChannels && (
                            <button
                              type="button"
                              onClick={() => navigate('/setup/channels')}
                              className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/60 px-2.5 py-0.5 font-medium text-blue-700 hover:bg-blue-100/70 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300 transition-colors cursor-pointer"
                            >
                              <Link2 className="size-3.5 shrink-0" />
                              连接飞书 / Telegram 等渠道
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {!agentId && (
                  <div className="space-y-5">
                    <div
                      aria-label="跟着提示亲手体验"
                      className="space-y-2.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300">
                            <Compass className="size-3.5" />
                          </span>
                          跟着提示亲手体验
                        </span>
                        <span className="text-xs text-muted-foreground">
                          真实操作引导，一步步跑通核心能力
                        </span>
                      </div>
                      <ExperienceCardCallout
                        visible={showExperienceCallout && !activeMissionId}
                        onDismiss={() => setShowExperienceCallout(false)}
                      />
                      <div
                        className={`grid gap-3.5 ${
                          goalsEnabled ? 'md:grid-cols-3' : 'md:grid-cols-2'
                        }`}
                      >
                        {(
                          goalsEnabled
                            ? ([
                                'long-term-goal',
                                'personal-loop',
                                'team-collab',
                              ] as readonly GuidedMissionId[])
                            : ([
                                'personal-loop',
                                'team-collab',
                              ] as readonly GuidedMissionId[])
                        ).map((missionId) => {
                          const mission = GUIDED_MISSIONS[missionId];
                          const isRunningMission =
                            activeMissionId === missionId;
                          const isCompleted =
                            completedMissions.includes(missionId);
                          const tone =
                            missionId === 'team-collab'
                              ? {
                                  cardActive:
                                    'border-indigo-400 bg-indigo-50/90 dark:border-indigo-500/70 dark:bg-indigo-950/40',
                                  cardIdle:
                                    'border-indigo-200/80 border-t-2 border-t-indigo-500 bg-indigo-50/55 hover:bg-indigo-50/90 hover:border-indigo-300 dark:border-indigo-900/60 dark:bg-indigo-950/25 dark:hover:bg-indigo-950/40',
                                  badge:
                                    'border-indigo-200 bg-white/90 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/70 dark:text-indigo-300',
                                  cta: 'text-indigo-700 dark:text-indigo-300',
                                }
                              : missionId === 'long-term-goal'
                                ? {
                                    cardActive:
                                      'border-amber-400 bg-amber-50/90 dark:border-amber-500/70 dark:bg-amber-950/40',
                                    cardIdle:
                                      'border-amber-200/80 border-t-2 border-t-amber-500 bg-amber-50/55 hover:bg-amber-50/90 hover:border-amber-300 dark:border-amber-900/60 dark:bg-amber-950/25 dark:hover:bg-amber-950/40',
                                    badge:
                                      'border-amber-200 bg-white/90 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/70 dark:text-amber-300',
                                    cta: 'text-amber-700 dark:text-amber-300',
                                  }
                                : {
                                    cardActive:
                                      'border-teal-500 bg-teal-50/90 dark:border-teal-500/70 dark:bg-teal-950/40',
                                    cardIdle:
                                      'border-teal-200/80 border-t-2 border-t-teal-600 bg-teal-50/55 hover:bg-teal-50/90 hover:border-teal-300 dark:border-teal-900/60 dark:bg-teal-950/25 dark:hover:bg-teal-950/40',
                                    badge:
                                      'border-teal-200 bg-white/90 text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/70 dark:text-teal-300',
                                    cta: 'text-teal-700 dark:text-teal-300',
                                  };
                          return (
                            <button
                              key={missionId}
                              type="button"
                              onClick={() => {
                                setShowExperienceCallout(false);
                                startMission(missionId);
                              }}
                              className={`group flex min-h-11 flex-col items-start justify-between gap-2.5 rounded-xl border p-4 text-left shadow-card transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                                isRunningMission
                                  ? tone.cardActive
                                  : tone.cardIdle
                              }`}
                            >
                              <span className="flex w-full items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${tone.badge}`}
                                  >
                                    {mission.badge}
                                  </span>
                                </span>
                                {isRunningMission ? (
                                  <span
                                    className={`text-xs font-semibold ${tone.cta}`}
                                  >
                                    进行中
                                  </span>
                                ) : isCompleted ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/80 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                    <Check className="size-3.5" />
                                    已体验
                                  </span>
                                ) : (
                                  <span
                                    className={`text-xs font-semibold group-hover:underline ${tone.cta}`}
                                  >
                                    开始引导 →
                                  </span>
                                )}
                              </span>
                              <span className="text-[15px] font-semibold leading-snug text-foreground">
                                {mission.title}
                              </span>
                              <span className="text-[13px] leading-5.5 text-muted-foreground">
                                {mission.subtitle}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div
                      aria-label="FanDot 核心能力入口"
                      className="space-y-2"
                    >
                      <div className="text-xs font-medium text-muted-foreground">
                        常用工作入口
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(goalsEnabled ? '/goals' : '/tasks')
                          }
                          className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border/80 bg-white px-3 py-2 text-left transition-colors hover:border-blue-300 hover:bg-surface/60 dark:bg-card dark:hover:border-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                            <Target className="size-3.5" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-foreground">
                              长期目标委托
                            </span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">
                              持续推进并核验交付
                            </span>
                          </span>
                          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (quickBot) quickBot.createGroup();
                            else navigate('/bot-groups');
                          }}
                          className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border/80 bg-white px-3 py-2 text-left transition-colors hover:border-violet-300 hover:bg-surface/60 dark:bg-card dark:hover:border-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
                            <Users className="size-3.5" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-foreground">
                              多 Dot 团队群聊
                            </span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">
                              专职小队 @ 协同派单
                            </span>
                          </span>
                          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-violet-600 dark:group-hover:text-violet-400" />
                        </button>

                        <button
                          type="button"
                          onClick={() => navigate('/tasks')}
                          className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border/80 bg-white px-3 py-2 text-left transition-colors hover:border-amber-300 hover:bg-surface/60 dark:bg-card dark:hover:border-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                            <Clock className="size-3.5" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-foreground">
                              例行巡检与推送
                            </span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">
                              按 Cron 定时自动执行
                            </span>
                          </span>
                          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-amber-600 dark:group-hover:text-amber-400" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              groupJid
                                ? `/memory?workspace=${encodeURIComponent(groupJid)}`
                                : '/memory',
                            )
                          }
                          className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border/80 bg-white px-3 py-2 text-left transition-colors hover:border-teal-300 hover:bg-surface/60 dark:bg-card dark:hover:border-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400">
                            <Brain className="size-3.5" strokeWidth={1.8} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-foreground">
                              工作区长期记忆
                            </span>
                            <span className="block truncate text-[11.5px] text-muted-foreground">
                              沉淀事实与版本溯源
                            </span>
                          </span>
                          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-teal-600 dark:group-hover:text-teal-400" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <SuggestionEntryCard />
              </div>
            </div>
          )}

          {!isDraftSession && groupJid && !agentId && (
            <StreamingDisplay
              groupJid={groupJid}
              isWaiting={!!isWaiting}
              senderName={agentIdentity.name}
              modelName={modelName}
              agentProfileId={agentProfileId}
              agentAvatarState={agentAvatarState}
              agentAvatarUrl={agentAvatarUrl}
              agentAvatarEmoji={agentAvatarEmoji}
              agentAvatarColor={agentAvatarColor}
              agentAvatarShape={agentAvatarShape}
              interactionMode={interactionMode}
            />
          )}
          {!isDraftSession && groupJid && agentId && (
            <StreamingDisplay
              groupJid={groupJid}
              isWaiting={!!isWaiting}
              agentId={agentId}
              senderName={agentIdentity.name}
              modelName={modelName}
              agentProfileId={agentProfileId}
              agentAvatarState={agentAvatarState}
              agentAvatarUrl={agentAvatarUrl}
              agentAvatarEmoji={agentAvatarEmoji}
              agentAvatarColor={agentAvatarColor}
              agentAvatarShape={agentAvatarShape}
              interactionMode={interactionMode}
            />
          )}

          {/* Inline streaming for spawn agents — parallel tasks in same chat */}
          {!isDraftSession &&
            groupJid &&
            !agentId &&
            spawnAgents.map((a) => (
              <StreamingDisplay
                key={a.id}
                groupJid={groupJid}
                isWaiting={true}
                agentId={a.id}
                senderName={a.name}
                agentAvatarUrl={agentAvatarUrl}
                agentAvatarEmoji={agentAvatarEmoji}
                agentAvatarColor={agentAvatarColor}
                agentAvatarShape={agentAvatarShape}
                interactionMode={interactionMode}
              />
            ))}
        </div>
      </div>

      {/* Scroll-to-bottom button: only visible when scrolled up into history */}
      {showScrollToBottom && (
        <div className="absolute right-5 bottom-4">
          <button
            onClick={scrollToBottom}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-surface hover:text-foreground cursor-pointer"
            title="回到底部"
            aria-label="回到底部"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
