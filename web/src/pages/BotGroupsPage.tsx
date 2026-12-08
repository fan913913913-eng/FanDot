import { buildDiscussionSettings } from '../features/bot-groups/discussion-settings';
import { SettingsDrawerTrigger } from '../components/layout/SettingsDrawer';
import { ConversationMessageBody } from '../components/chat/ConversationMessageBody';
import { GroupConversationMessage } from '../features/bot-groups/GroupConversationMessage';
import { joinsPreviousMessage } from '../lib/message-grouping';
import { PocketTrigger } from '../features/pocket/PocketPanel';
import { botGroupMessageType } from '../../../src/bot-groups/message-projection';
import { DiscussionWorkPanel } from '../features/bot-groups/DiscussionWorkPanel';
import { DurableApprovals } from '../features/pocket/DurableApprovals';
import { SessionMcpTools } from '../features/pocket/SessionMcpTools';
import {
  DiscussionActivity,
  DiscussionSettingsForm,
} from '../features/bot-groups/DiscussionControls';
import { CreateBotGroupForm } from '../features/bot-groups/CreateBotGroupForm';
import { GroupSettingsSheet } from '../features/bot-groups/GroupSettingsSheet';
import {
  ConversationNavigationTrigger,
  useQuickBot,
} from '../components/agents/QuickBotDialog';
import { Plus, Users } from 'lucide-react';
import { MentionComposer } from '../features/bot-groups/MentionComposer';
import { extractMentionIds } from '../features/bot-groups/mention-composer';
import { BotIdentityAvatar } from '../components/common/BotIdentityAvatar';
import {
  botWorkAvatarState,
  handoffAvatarState,
  memberIdentity,
  profileIdentity,
} from '../components/common/bot-avatar/product-state';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useProductContext } from '../components/layout/ContextPanel';
import { Sheet } from '../components/ui/sheet';
import {
  ArrowLeft,
  ArrowUp,
  Brain,
  Loader2,
  MessagesSquare,
  RefreshCw,
  Settings,
  Settings2,
} from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useKeyboardHeight } from '../hooks/useKeyboardHeight';
import { ConversationDock } from '../components/chat/ConversationDock';
import { api } from '../api/client';
import { wsManager } from '../api/ws';
import { useAuthStore } from '../stores/auth';
import { useAgentProfilesStore } from '../stores/agent-profiles';
import { useGuidedMissionStore } from '../stores/guidedMission';
import {
  GroupExecutions,
  HandoffCard,
  handoffStatusLabel,
} from '../features/bot-groups/GroupExecutions';
import {
  useBotGroup,
  useGroupCommand,
} from '../features/bot-groups/useBotGroup';
import type {
  BotGroup,
  BotGroupMessage,
  BotGroupSnapshot,
} from '../../../src/bot-groups/types';

type Options = {
  profiles: { id: string; name: string; is_default: number }[];
  workspaces: { jid: string; name: string; profile_id: string }[];
};
const control = 'min-h-11 rounded-lg border bg-background px-3 text-sm';
const button = 'min-h-11 rounded-lg border px-4 text-sm disabled:opacity-50';

export function BotGroupsPage() {
  const { groupId } = useParams();
  return groupId ? (
    <GroupConversation key={groupId} id={groupId} />
  ) : (
    <GroupList />
  );
}
function GroupList() {
  const navigation = useQuickBot();
  const actor = useAuthStore((s) => s.user?.id);
  const [items, setItems] = useState<BotGroup[]>([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    let alive = true,
      version = 0;
    const load = async () => {
      const ticket = ++version;
      try {
        const list = await api.get<{ groups: BotGroup[] }>('/api/bot-groups');
        if (
          !alive ||
          ticket !== version ||
          useAuthStore.getState().user?.id !== actor
        )
          return;
        setItems(list.groups);
        setError('');
      } catch {
        if (alive && ticket === version)
          setError('无法读取群聊，请刷新并核对登录状态。');
      }
    };
    setItems([]);

    const stops = [
      wsManager.on('connected', () => void load()),
      wsManager.on('bot_group_update', () => void load()),
      wsManager.on('bot_group_access_revoked', () => void load()),
    ];
    const visible = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener('online', visible);
    document.addEventListener('visibilitychange', visible);
    const timer = setInterval(visible, 15000);
    void load();
    return () => {
      alive = false;
      stops.forEach((s) => s());
      clearInterval(timer);
      window.removeEventListener('online', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [actor]);
  return (
    <main
      className="mx-auto max-w-4xl space-y-6 p-4 pb-28 sm:p-8"
      aria-label="Bot 群聊"
    >
      <Link to="/bots" className="text-sm text-muted-foreground">
        返回我的 Dot
      </Link>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
            <Users className="size-5" />
          </div>
          <div>
            <h1 className="product-page-title">团队群聊</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              和团队一起交代、推进和查看工作。
            </p>
          </div>
        </div>
        <button
          type="button"
          className="product-action flex min-h-11 items-center gap-2"
          onClick={() =>
            navigation ? navigation.createGroup() : setCreating(true)
          }
        >
          <Plus className="size-5" />
          新建群聊
        </button>
      </div>
      <nav aria-label="团队栏目" className="team-switcher">
        <Link to="/bots?view=team">Bots</Link>
        <Link to="/bot-groups" aria-current="page">
          群聊
        </Link>
      </nav>
      {error && <p role="alert">{error}</p>}
      <section aria-label="我的群聊" className="space-y-3">
        {items.map((group) => (
          <Link
            key={group.id}
            to={'/bot-groups/' + group.id}
            className="product-list-row flex items-center justify-between gap-3 hover:border-violet-300 dark:hover:border-violet-700"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
                <Users className="size-4" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold text-foreground">
                  {group.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span className="font-mono">{group.message_count}</span> 条消息
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                group.state === 'archived'
                  ? 'bg-surface text-muted-foreground'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
              }`}
            >
              {group.state === 'archived' ? '已归档' : '进行中'}
            </span>
          </Link>
        ))}
        {!items.length && (
          <div className="rounded-xl border border-border bg-card p-6 text-center shadow-card">
            <p className="text-sm text-muted-foreground">暂无可访问的群聊。</p>
          </div>
        )}
      </section>
      {creating && <CreateBotGroupForm />}
    </main>
  );
}

function GroupConversation({ id }: { id: string }) {
  const navigation = useQuickBot();
  const context = useProductContext();
  const [workParams] = useSearchParams();
  const requestedWork = workParams.get('work');
  const openedWork = useRef<string | null>(null);
  const desktop = useMediaQuery('(min-width: 768px)');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { keyboardHeight } = useKeyboardHeight();
  const timeline = useRef<HTMLElement>(null),
    stick = useRef(true),
    timelineHeight = useRef(0);
  const actor = useAuthStore((s) => s.user?.id);
  const profiles = useAgentProfilesStore((s) => s.profiles);
  const modelConfigs = useAgentProfilesStore((s) => s.modelConfigs);
  const defaultModelConfigId = useAgentProfilesStore(
    (s) => s.defaultModelConfigId,
  );
  const loadProfiles = useAgentProfilesStore((s) => s.loadProfiles);
  const updateProfile = useAgentProfilesStore((s) => s.updateProfile);
  const [thinkingSaving, setThinkingSaving] = useState(false);
  useEffect(() => {
    // Always re-read on entry so a Dot's latest avatar replaces the cached one.
    void loadProfiles();
  }, [loadProfiles]);
  const { snapshot, verified, refreshing, error, refresh, applySnapshot } =
    useBotGroup(id);
  const activeBotProfiles = useMemo(() => {
    const botIds = new Set(
      (snapshot?.members ?? [])
        .filter((member) => member.kind === 'bot' && member.state === 'active')
        .map((member) => member.subject_id),
    );
    const matched = profiles.filter((profile) => botIds.has(profile.id));
    if (matched.length > 0) return matched;
    const fallback = profiles.find(
      (profile) =>
        profile.owner_user_id === actor &&
        profile.is_default &&
        profile.status === 'active',
    );
    return fallback ? [fallback] : [];
  }, [snapshot?.members, profiles, actor]);
  const coordinatorProfile = useMemo(() => {
    const coordId = snapshot?.discussion?.settings?.coordinator_profile_id;
    return (
      activeBotProfiles.find((p) => p.id === coordId) ?? activeBotProfiles[0]
    );
  }, [activeBotProfiles, snapshot?.discussion?.settings?.coordinator_profile_id]);
  const teamModelInfo = useMemo(() => {
    const entries = activeBotProfiles
      .map((profile) => {
        const configId = profile.model_config_id ?? defaultModelConfigId;
        const config = modelConfigs.find((m) => m.id === configId);
        const model = config?.anthropic_model || config?.name || '';
        return { name: profile.name, model };
      })
      .filter((entry) => entry.model);
    const uniqueModels = [...new Set(entries.map((e) => e.model))];
    const defaultCfg = modelConfigs.find((m) => m.id === defaultModelConfigId);
    const fallbackModel = defaultCfg?.anthropic_model || defaultCfg?.name || '';
    const summary =
      uniqueModels.length === 1
        ? uniqueModels[0]
        : uniqueModels.length > 1
          ? `${uniqueModels[0]} 等 ${uniqueModels.length} 个模型`
          : fallbackModel;
    const tooltip =
      entries.length > 0
        ? entries.map((e) => `${e.name}：${e.model}`).join('\n')
        : summary
          ? `当前默认模型：${summary}`
          : '';
    return { summary, tooltip };
  }, [activeBotProfiles, modelConfigs, defaultModelConfigId]);
  const teamEffort =
    coordinatorProfile?.effective_runtime_policy?.reasoning?.effort ??
    coordinatorProfile?.runtime_policy?.reasoning?.effort ??
    'inherit';
  const editableBotProfiles = useMemo(
    () => activeBotProfiles.filter((profile) => profile.owner_user_id === actor),
    [activeBotProfiles, actor],
  );
  const teamThinkingOn = teamEffort !== 'off' && teamEffort !== 'inherit';
  const handleSelectTeamThinkingEffort = useCallback(
    async (nextEffort: 'off' | 'low') => {
      if (editableBotProfiles.length === 0 || thinkingSaving) return;
      if ((nextEffort === 'low') === teamThinkingOn) return;
      setThinkingSaving(true);
      try {
        await Promise.all(
          editableBotProfiles.map((profile) =>
            updateProfile(profile.id, {
              runtime_policy: { reasoning: { effort: nextEffort } },
            }),
          ),
        );
        toast.success(
          nextEffort === 'low' ? '已开启团队思考' : '已关闭团队思考',
        );
      } catch {
        toast.error('切换团队思考模式失败，请稍后重试');
      } finally {
        setThinkingSaving(false);
      }
    },
    [editableBotProfiles, teamThinkingOn, thinkingSaving, updateProfile],
  );
  const command = useGroupCommand(id);
  const [enabled, setEnabled] = useState(false),
    [handoffsEnabled, setHandoffsEnabled] = useState(false),
    [cloudHandoffsEnabled, setCloudHandoffsEnabled] = useState(false),
    [cloudApprovalsEnabled, setCloudApprovalsEnabled] = useState(false),
    [cloudDevicesEnabled, setCloudDevicesEnabled] = useState(false),
    [dispatch, setDispatch] = useState(true),
    [options, setOptions] = useState<Options>({ profiles: [], workspaces: [] });
  const [draft, setDraft] = useState(''),
    [mentions, setMentions] = useState<string[]>([]);
  const [username, setUsername] = useState(''),
    [role, setRole] = useState('member');
  const [rename, setRename] = useState(''),
    [description, setDescription] = useState('');
  const [profileId, setProfileId] = useState(''),
    [scope, setScope] = useState('');
  const [older, setOlder] = useState<BotGroupMessage[]>([]),
    [more, setMore] = useState(false),
    [paging, setPaging] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<
    Array<{
      id: string;
      content: string;
      mentions: string[];
      created_at: string;
      afterSeq: number;
    }>
  >([]);
  const [awaitingReply, setAwaitingReply] = useState<{
    afterSeq: number;
    targetNames: string[];
    startedAt: number;
  } | null>(null);
  const [waitingStartedAt, setWaitingStartedAt] = useState<number | null>(null);
  const [waitingElapsedSec, setWaitingElapsedSec] = useState(0);
  const pageGeneration = useRef(0);
  const current = useRef(snapshot);
  current.current = snapshot;
  useEffect(() => {
    let alive = true;
    setEnabled(false);
    setHandoffsEnabled(false);
    setCloudHandoffsEnabled(false);
    setCloudApprovalsEnabled(false);
    setCloudDevicesEnabled(false);
    setOptions({ profiles: [], workspaces: [] });
    setDraft('');
    setMentions([]);
    setOptimisticMessages([]);
    setAwaitingReply(null);
    setWaitingStartedAt(null);
    setWaitingElapsedSec(0);
    void Promise.all([
      api.get<{
        enabled: boolean;
        handoffs_enabled?: boolean;
        cloud_handoffs_enabled?: boolean;
        cloud_approvals_enabled?: boolean;
        cloud_devices_enabled?: boolean;
      }>('/api/bot-groups/availability'),
      api.get<Options>('/api/bot-groups/options'),
    ])
      .then(([availability, choices]) => {
        if (alive && useAuthStore.getState().user?.id === actor) {
          setEnabled(availability.enabled);
          setHandoffsEnabled(availability.handoffs_enabled === true);
          setCloudHandoffsEnabled(availability.cloud_handoffs_enabled === true);
          setCloudDevicesEnabled(availability.cloud_devices_enabled === true);
          setCloudApprovalsEnabled(
            availability.cloud_approvals_enabled === true,
          );
          setOptions(choices);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [actor, id]);
  useEffect(() => {
    pageGeneration.current++;
    setOlder([]);
    setPaging(false);
    setMore(snapshot?.has_more ?? false);
  }, [snapshot]);
  const finish = useCallback(
    (next?: BotGroupSnapshot | { snapshot?: BotGroupSnapshot } | null) => {
      const nextSnapshot =
        next && 'group' in next
          ? next
          : next && 'snapshot' in next
            ? next.snapshot
            : undefined;
      if (nextSnapshot) {
        applySnapshot(nextSnapshot);
      } else {
        refresh();
      }
    },
    [applySnapshot, refresh],
  );
  const mutate = async (path: string, body: Record<string, unknown>) => {
    const reply = await command.submit(path, 'PATCH', body);
    finish(reply?.snapshot);
    return reply;
  };
  const pendingMessage =
    command.pending?.path === `/api/bot-groups/${id}/messages`;
  async function send() {
    const outgoingContent = draft;
    const outgoingMentions = mentions;
    if (!outgoingContent.trim()) return;
    const availableMentionBots = (snapshot?.members ?? [])
      .filter((member) => member.kind === 'bot' && member.available)
      .map((member) => ({
        id: member.subject_id,
        name: member.display_name,
      }));
    const resolvedMentions = extractMentionIds(
      outgoingContent,
      outgoingMentions,
      availableMentionBots,
      8,
    );
    const beforeSeq = snapshot?.last_seq ?? 0;
    const mentionNameMap = new Map(
      availableMentionBots.map((bot) => [bot.id, bot.name]),
    );
    const targetNames =
      resolvedMentions.length > 0
        ? resolvedMentions
            .map((botId) => mentionNameMap.get(botId))
            .filter((name): name is string => Boolean(name))
        : availableMentionBots.slice(0, 3).map((bot) => bot.name);
    const optimisticId = `optimistic:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
    const willExpectBotReply =
      availableMentionBots.length > 0 &&
      (resolvedMentions.length > 0 ||
        snapshot?.discussion?.settings?.enabled ||
        (handoffsEnabled && dispatch && snapshot?.membership.role === 'owner'));
    // Show the user's message immediately (0ms perceived latency) instead of waiting for HTTP + refetch.
    setDraft('');
    setMentions([]);
    setOptimisticMessages((prev) => [
      ...prev,
      {
        id: optimisticId,
        content: outgoingContent,
        mentions: resolvedMentions,
        created_at: new Date().toISOString(),
        afterSeq: beforeSeq,
      },
    ]);
    if (willExpectBotReply) {
      setAwaitingReply({
        afterSeq: beforeSeq,
        targetNames,
        startedAt: Date.now(),
      });
    }
    const reply = await command.submit(
      `/api/bot-groups/${id}/messages`,
      'POST',
      {
        content: outgoingContent,
        mentions: resolvedMentions,
        ...(handoffsEnabled
          ? { dispatch: dispatch && snapshot?.membership.role === 'owner' }
          : {}),
      },
    );
    setOptimisticMessages((prev) =>
      prev.filter((item) => item.id !== optimisticId),
    );
    if (reply) {
      useGuidedMissionStore.getState().notifyComposerSent('group');
      finish(reply.snapshot);
    } else {
      setDraft(outgoingContent);
      setMentions(outgoingMentions);
      setAwaitingReply(null);
      finish();
    }
  }
  async function page() {
    if (!snapshot || paging) return;
    const ticket = ++pageGeneration.current;
    const first = older[0]?.seq ?? snapshot.messages[0]?.seq;
    if (!first) return;
    setPaging(true);
    try {
      const response = await api.get<BotGroupSnapshot>(
        `/api/bot-groups/${id}?before_seq=${first}&limit=50`,
      );
      if (
        pageGeneration.current !== ticket ||
        useAuthStore.getState().user?.id !== actor
      )
        return;
      if (
        response.epoch !== current.current?.epoch ||
        response.revision !== current.current.revision
      ) {
        refresh();
        return;
      }
      setOlder((previous) => [...response.messages, ...previous]);
      setMore(response.has_more);
    } catch {
      refresh();
    } finally {
      if (pageGeneration.current === ticket) setPaging(false);
    }
  }
  const pendingPrefill = useGuidedMissionStore((s) => s.pendingPrefill);
  useEffect(() => {
    if (!pendingPrefill || pendingPrefill.target !== 'group' || !snapshot)
      return;
    const consumed = useGuidedMissionStore.getState().consumePrefill('group');
    if (!consumed) return;
    setDraft(consumed.text);
    // Match @DisplayName tokens in the prefill against real group bot members
    // so structured mention dispatch works immediately when the user sends.
    const availableBots = snapshot.members
      .filter((member) => member.kind === 'bot' && member.available)
      .map((member) => ({
        id: member.subject_id,
        name: member.display_name,
      }));
    setMentions(extractMentionIds(consumed.text, [], availableBots, 8));
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLTextAreaElement>(
        '.group-message-input',
      );
      if (!el) return;
      el.focus();
      const end = consumed.text.length;
      el.setSelectionRange(end, end);
    });
  }, [pendingPrefill, snapshot]);

  const owner = snapshot?.membership.role === 'owner',
    moderator = owner || snapshot?.membership.role === 'moderator';
  const writable =
    verified &&
    enabled &&
    snapshot?.group.state === 'active' &&
    !command.busy &&
    !command.pending;
  const configurable = verified && !command.busy && !command.pending;
  const commandRef = useRef(command);
  commandRef.current = command;
  const post = useCallback(
    async (path: string, body: Record<string, unknown>) => {
      const reply = await commandRef.current.submit(path, 'POST', body);
      finish(reply?.snapshot);
      return reply;
    },
    [finish],
  );
  const timelineMessages = snapshot ? [...older, ...snapshot.messages] : [];
  const streamingHandoffs = useMemo(() => {
    if (!snapshot?.handoffs?.length) return [];
    const results: Array<{
      id: string;
      botId: string;
      displayName: string;
      partialText: string;
      member: BotGroupSnapshot['members'][number] | undefined;
    }> = [];
    for (const task of snapshot.handoffs) {
      if (task.state !== 'running') continue;
      let partialText = '';
      try {
        const parsed = JSON.parse(task.progress || '{}') as {
          partial_text?: unknown;
        };
        if (typeof parsed.partial_text === 'string') {
          partialText = parsed.partial_text.trim();
        }
      } catch {
        /* ignore malformed progress */
      }
      if (!partialText) continue;
      const member = snapshot.members.find(
        (m) => m.kind === 'bot' && m.subject_id === task.target_bot_id,
      );
      results.push({
        id: task.id,
        botId: task.target_bot_id,
        displayName: member?.display_name ?? 'Dot',
        partialText,
        member,
      });
    }
    return results;
  }, [snapshot]);
  const streamingBotIds = useMemo(
    () => new Set(streamingHandoffs.map((item) => item.botId)),
    [streamingHandoffs],
  );
  const streamingCharsTotal = useMemo(
    () =>
      streamingHandoffs.reduce((sum, item) => sum + item.partialText.length, 0),
    [streamingHandoffs],
  );
  const activeBackendResponders = useMemo(() => {
    if (!snapshot) return [] as string[];
    const names: string[] = [];
    const pushName = (botId: string) => {
      if (streamingBotIds.has(botId)) return;
      const display =
        snapshot.members.find(
          (member) => member.kind === 'bot' && member.subject_id === botId,
        )?.display_name ?? 'Dot';
      if (!names.includes(display)) names.push(display);
    };
    for (const task of snapshot.handoffs ?? []) {
      if (task.state === 'pending' || task.state === 'running') {
        pushName(task.target_bot_id);
      }
    }
    if (snapshot.discussion?.run?.status === 'running') {
      const activeMembers = (snapshot.discussion.member_tasks ?? []).filter(
        (member) => member.state === 'active',
      );
      if (activeMembers.length > 0) {
        for (const member of activeMembers) pushName(member.profile_id);
      } else {
        const coordId = snapshot.discussion.settings?.coordinator_profile_id;
        if (coordId) pushName(coordId);
      }
    }
    return names;
  }, [snapshot, streamingBotIds]);
  const isDiscussionRunning = snapshot?.discussion?.run?.status === 'running';
  const hasBackendWaiting =
    activeBackendResponders.length > 0 ||
    (isDiscussionRunning && streamingHandoffs.length === 0);

  useEffect(() => {
    if (!awaitingReply) return;
    if (hasBackendWaiting || streamingHandoffs.length > 0) {
      setAwaitingReply(null);
      return;
    }
    const hasNewBotMessage = (snapshot?.messages ?? []).some(
      (msg) =>
        msg.seq > awaitingReply.afterSeq &&
        msg.author_kind === 'bot' &&
        (msg.message_type ?? botGroupMessageType(msg)) !== 'status',
    );
    if (hasNewBotMessage) {
      setAwaitingReply(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setAwaitingReply(null);
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [
    awaitingReply,
    hasBackendWaiting,
    streamingHandoffs.length,
    snapshot?.messages,
  ]);

  const groupWaitingInfo = useMemo(() => {
    if (command.busy && pendingMessage) {
      return {
        label: '正在发送消息…',
        detail: '正在将消息投递给群聊成员',
      };
    }
    if (hasBackendWaiting) {
      const namesText =
        activeBackendResponders.length > 0
          ? activeBackendResponders.join('、')
          : '团队成员';
      const rawActivity = snapshot?.discussion?.run?.activity?.trim();
      return {
        label: `${namesText} 正在思考并回复…`,
        detail:
          rawActivity && rawActivity !== '正在回复…'
            ? rawActivity
            : '正在调用模型生成回复，完成后会自动显示',
      };
    }
    if (awaitingReply) {
      const namesText =
        awaitingReply.targetNames.length > 0
          ? awaitingReply.targetNames.join('、')
          : '团队成员';
      return {
        label: `${namesText} 正在思考并回复…`,
        detail: '已派发给团队成员，模型推理中请稍候',
      };
    }
    return null;
  }, [
    command.busy,
    pendingMessage,
    hasBackendWaiting,
    activeBackendResponders,
    snapshot?.discussion?.run?.activity,
    awaitingReply,
  ]);

  const isWaitingForReply = groupWaitingInfo !== null;
  useEffect(() => {
    if (!isWaitingForReply) {
      setWaitingStartedAt(null);
      setWaitingElapsedSec(0);
      return;
    }
    const started = waitingStartedAt ?? awaitingReply?.startedAt ?? Date.now();
    if (waitingStartedAt === null) setWaitingStartedAt(started);
    const update = () => {
      setWaitingElapsedSec(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [isWaitingForReply, waitingStartedAt, awaitingReply?.startedAt]);

  const selectedTask = snapshot?.handoffs?.find(
    (task) => context.content?.key === 'handoff:' + task.id,
  );
  useEffect(() => {
    if (!snapshot || !selectedTask) {
      if (context.content?.key.startsWith('handoff:')) context.close();
      return;
    }
    context.update(
      'handoff:' + selectedTask.id,
      <HandoffCard
        key={selectedTask.id}
        task={selectedTask}
        snapshot={snapshot}
        verified={configurable}
        enabled={handoffsEnabled}
        post={post}
      />,
    );
  }, [
    snapshot,
    selectedTask,
    configurable,
    handoffsEnabled,
    post,
    context.update,
  ]);
  const hasTimeline = !!snapshot;
  useLayoutEffect(() => {
    const element = timeline.current;
    if (!element) return;
    const resize = () => {
      // Viewport/composer resize is layout, not an intentional scroll away.
      timelineHeight.current = element.clientHeight;
      if (stick.current) element.scrollTop = element.scrollHeight;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    const dock = element
      .closest('[data-conversation-canvas]')
      ?.querySelector('[data-composer-dock]');
    if (dock) observer.observe(dock);
    resize();
    return () => observer.disconnect();
  }, [hasTimeline]);
  useEffect(() => {
    if (timeline.current && stick.current)
      timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [
    snapshot?.last_seq,
    snapshot?.handoffs,
    optimisticMessages.length,
    streamingCharsTotal,
    isWaitingForReply,
    keyboardHeight,
  ]);
  function inspectTask(
    task: NonNullable<BotGroupSnapshot['handoffs']>[number],
  ) {
    if (!snapshot) return;
    context.open({
      key: 'handoff:' + task.id,
      title: '当前工作',
      description: '进度、审批与任务控制。',
      body: (
        <HandoffCard
          key={task.id}
          task={task}
          snapshot={snapshot}
          verified={configurable}
          enabled={handoffsEnabled}
          post={post}
        />
      ),
    });
  }
  useEffect(() => {
    openedWork.current = null;
  }, [actor, id, requestedWork]);
  useEffect(() => {
    if (
      !verified ||
      !snapshot ||
      !requestedWork ||
      openedWork.current === requestedWork
    )
      return;
    const task = snapshot.handoffs?.find((item) => item.id === requestedWork);
    if (!task) return;
    openedWork.current = requestedWork;
    context.open({
      key: 'handoff:' + task.id,
      title: '当前工作',
      description: '进度、审批与任务控制。',
      body: (
        <HandoffCard
          key={task.id}
          task={task}
          snapshot={snapshot}
          verified={configurable}
          enabled={handoffsEnabled}
          post={post}
        />
      ),
    });
  }, [
    requestedWork,
    snapshot,
    verified,
    configurable,
    handoffsEnabled,
    post,
    context.open,
  ]);
  function activity(task: NonNullable<BotGroupSnapshot['handoffs']>[number]) {
    if (!snapshot) return null;
    return (
      <button
        key={task.id}
        type="button"
        className="group-task-activity"
        data-handoff-id={task.id}
        onClick={() => inspectTask(task)}
      >
        <BotIdentityAvatar
          bot={(() => {
            const member = snapshot.members.find(
              (m) => m.kind === 'bot' && m.subject_id === task.target_bot_id,
            );
            return member
              ? memberIdentity(member)
              : { profile_id: task.target_bot_id, name: '历史 Bot' };
          })()}
          state={handoffAvatarState(task, verified)}
        />
        <span>
          {snapshot.members.find(
            (member) => member.subject_id === task.target_bot_id,
          )?.display_name ?? 'Bot'}{' '}
          · {handoffStatusLabel(task)}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">查看</span>
      </button>
    );
  }
  const commandFeedback = (
    <>
      {command.error && <p role="alert">{command.error}</p>}
      {command.pending &&
        !(pendingMessage && command.busy && optimisticMessages.length > 0) && (
          <div className="rounded-xl border p-3">
            <p className="text-sm" role="status">
              {command.busy
                ? '正在提交，请稍候…'
                : '有一项操作等待确认；重新连接只读取状态。'}
            </p>
            <button
              className={button + ' mt-2'}
              disabled={command.busy || !verified || !snapshot}
              onClick={async () => {
                const reply = await command.retry();
                if (reply && pendingMessage) {
                  setDraft('');
                  setMentions([]);
                }
                finish(reply);
              }}
            >
              {command.busy ? '正在核对…' : '使用原标识重试操作'}
            </button>
          </div>
        )}
    </>
  );
  return (
    <main
      className="group-conversation"
      data-conversation-canvas
      aria-busy={!snapshot && refreshing}
      data-sync-state={verified ? 'verified' : 'unverified'}
      data-discussion-status={snapshot?.discussion?.run?.status ?? 'none'}
      aria-label="群聊会话"
    >
      <header className="group-conversation-header">
        {navigation && !desktop ? (
          <ConversationNavigationTrigger />
        ) : (
          <Link
            to="/bot-groups"
            aria-label="返回群聊列表"
            className="product-icon-action"
          >
            <ArrowLeft size={19} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-base font-semibold">
              {snapshot?.group.name ?? '群聊'}
            </h1>
            {teamModelInfo.summary && (
              <span
                className="hidden min-w-0 max-w-[180px] shrink-0 items-center truncate rounded-full border border-border/80 bg-surface px-2.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex"
                title={teamModelInfo.tooltip}
              >
                <span className="truncate">{teamModelInfo.summary}</span>
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {snapshot?.members
              .filter(
                (member) => member.kind === 'bot' && member.state === 'active',
              )
              .map((member) => member.display_name)
              .join(' · ')}
          </p>
        </div>
        {owner && handoffsEnabled && snapshot && (
          <button
            type="button"
            disabled={!configurable}
            onClick={() => {
              const nextEnabled = !snapshot.discussion?.settings?.enabled;
              const body = buildDiscussionSettings(snapshot, {
                enabled: nextEnabled,
                ...(nextEnabled ? { policy: 'relay-v1' } : {}),
              });
              if (
                nextEnabled &&
                (!body.coordinator_profile_id ||
                  !body.participant_profile_ids.length)
              ) {
                setSettingsOpen(true);
                return;
              }
              void command
                .submit(
                  `/api/bot-groups/${id}/discussion-settings`,
                  'PATCH',
                  body,
                )
                .then(() => finish());
            }}
            className={
              snapshot.discussion?.settings?.enabled
                ? 'inline-flex shrink-0 items-center gap-2 rounded-full border border-primary/40 bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50 cursor-pointer'
                : 'inline-flex shrink-0 items-center gap-2 rounded-full border border-primary/40 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-xs transition-colors hover:bg-brand-100 disabled:opacity-50 cursor-pointer'
            }
            title={
              snapshot.discussion?.settings?.enabled
                ? '已开启允许 Dot 相互回应（按轮讨论），点击可关闭'
                : '当前已关闭，点击开启「允许 Dot 相互回应」按轮讨论'
            }
          >
            {snapshot.discussion?.settings?.enabled ? (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/80 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
            ) : (
              <MessagesSquare className="size-3.5" />
            )}
            <span>
              {snapshot.discussion?.settings?.enabled
                ? '允许 Dot 相互回应 · 已开启'
                : '允许 Dot 相互回应 · 已关闭'}
            </span>
          </button>
        )}
        <PocketTrigger />
        <SettingsDrawerTrigger className="md:hidden shrink-0">
          <Settings size={18} />
        </SettingsDrawerTrigger>
        <button
          type="button"
          aria-label="刷新群聊"
          onClick={refresh}
          className={
            verified
              ? 'sr-only focus:not-sr-only min-h-11 text-xs text-muted-foreground'
              : 'product-icon-action'
          }
        >
          <RefreshCw size={19} aria-hidden="true" />
        </button>
        <button
          className="product-icon-action"
          aria-label="群聊设置"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings2 size={19} />
        </button>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {snapshot && (
        <>
          {snapshot.group.state === 'archived' && <p>此群聊已归档。</p>}
          <section
            aria-label="群聊时间线"
            ref={timeline}
            data-conversation-timeline
            onScroll={() => {
              // A reader can reach the top before ResizeObserver has delivered
              // the preceding viewport change. This is still an intentional
              // move away from the bottom and must not be discarded as resize.
              if (
                timeline.current &&
                timeline.current.scrollTop <= 0 &&
                timeline.current.scrollHeight - timeline.current.clientHeight >=
                  100
              ) {
                stick.current = false;
                return;
              }
              if (
                timeline.current &&
                timeline.current.clientHeight === timelineHeight.current
              )
                stick.current =
                  timeline.current.scrollHeight -
                    timeline.current.scrollTop -
                    timeline.current.clientHeight <
                  100;
            }}
            className="group-timeline"
          >
            {more && (
              <button
                className={button}
                onClick={() => void page()}
                disabled={paging}
              >
                加载更早消息
              </button>
            )}
            {timelineMessages.map((message, index) => {
              if (
                (message.message_type ?? botGroupMessageType(message)) ===
                'status'
              ) {
                if (
                  index > 0 &&
                  (timelineMessages[index - 1].message_type ??
                    botGroupMessageType(timelineMessages[index - 1])) ===
                    'status'
                )
                  return null;
                const next = timelineMessages.findIndex(
                  (item, i) =>
                    i > index &&
                    (item.message_type ?? botGroupMessageType(item)) !==
                      'status',
                );
                const entries = timelineMessages.slice(
                  index,
                  next < 0 ? undefined : next,
                );
                return (
                  <details key={message.id} className="group-system-history">
                    <summary>团队动态 · {entries.length} 条</summary>
                    {entries.map((item) => (
                      <article
                        key={item.id}
                        data-message-id={item.id}
                        data-seq={item.seq}
                        className="py-2"
                      >
                        <time dateTime={item.created_at}>
                          {new Date(item.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                        <p>{item.content}</p>
                      </article>
                    ))}
                  </details>
                );
              }
              const previous = timelineMessages[index - 1];
              const grouped =
                previous &&
                (previous.message_type ?? botGroupMessageType(previous)) !==
                  'status' &&
                joinsPreviousMessage(
                  {
                    author: previous.author_kind + ':' + previous.author_id,
                    timestamp: previous.created_at,
                  },
                  {
                    author: message.author_kind + ':' + message.author_id,
                    timestamp: message.created_at,
                  },
                );
              return (
                <GroupConversationMessage
                  key={message.id}
                  message={message}
                  snapshot={snapshot}
                  actor={actor}
                  grouped={!!grouped}
                  verified={verified}
                >
                  <GroupMessageBody message={message} snapshot={snapshot} />
                  {snapshot.handoffs
                    ?.filter((task) => task.source_message_id === message.id)
                    .map(activity)}
                </GroupConversationMessage>
              );
            })}
            {snapshot.handoffs
              ?.filter(
                (task) =>
                  ![...older, ...snapshot.messages].some(
                    (message) => message.id === task.source_message_id,
                  ),
              )
              .map(activity)}
            {optimisticMessages.map((msg) => (
              <article
                key={msg.id}
                className="group-message opacity-85"
                data-author-kind="user"
                data-self="true"
              >
                <div className="flex min-h-11 items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex min-w-0 flex-1 items-center gap-2">
                    <span className="font-medium text-foreground">你</span>
                    <span className="text-[11px] text-muted-foreground">
                      发送中…
                    </span>
                  </span>
                </div>
                <div className="group-message-body">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">
                    {msg.content}
                  </p>
                </div>
              </article>
            ))}
            {streamingHandoffs.map((stream) => (
              <article
                key={'stream:' + stream.id}
                className="group-message mb-2 w-full border-b border-border/75 pb-4"
                data-author-kind="bot"
                data-self="false"
                aria-live="polite"
              >
                <div className="flex min-h-11 items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex min-w-0 flex-1 items-center gap-2">
                    <span className="inline-flex size-11 shrink-0 items-center justify-center">
                      <BotIdentityAvatar
                        bot={(() => {
                          const profile = profiles.find(
                            (candidate) => candidate.id === stream.botId,
                          );
                          return profile
                            ? profileIdentity(profile)
                            : stream.member
                              ? memberIdentity(stream.member)
                              : {
                                  profile_id: stream.botId,
                                  name: stream.displayName,
                                };
                        })()}
                        state="working"
                        size="lg"
                      />
                    </span>
                    <span className="font-medium text-foreground">
                      {stream.displayName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-primary dark:bg-brand-950/60">
                      <Loader2 className="size-3 animate-spin" />
                      正在输出…
                    </span>
                  </span>
                </div>
                <div className="group-message-body">
                  <ConversationMessageBody
                    content={stream.partialText}
                    bot
                  />
                </div>
              </article>
            ))}
            {groupWaitingInfo && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 flex items-start gap-3 rounded-2xl border border-primary/20 bg-surface/90 px-4 py-3 text-sm shadow-xs"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-primary dark:bg-brand-950/60">
                  <Loader2 className="size-4 animate-spin" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">
                      {groupWaitingInfo.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center gap-1"
                    >
                      <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                      <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                    </span>
                    {waitingElapsedSec > 0 && (
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                        已等待 {waitingElapsedSec}s
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {groupWaitingInfo.detail}
                  </p>
                </div>
              </div>
            )}
          </section>
          <ConversationDock>
            {owner && handoffsEnabled && (
              <div
                data-guide-anchor="group-mutual-reply-bar"
                data-mutual-reply-enabled={String(
                  !!snapshot.discussion?.settings?.enabled,
                )}
                className={
                  snapshot.discussion?.settings?.enabled
                    ? 'mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/35 bg-brand-50/85 px-3.5 py-2 text-xs shadow-xs'
                    : 'mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-surface/95 px-3.5 py-2 text-xs shadow-xs'
                }
              >
                <div className="flex min-w-0 items-center gap-2">
                  <MessagesSquare
                    className={
                      snapshot.discussion?.settings?.enabled
                        ? 'size-4 shrink-0 text-primary'
                        : 'size-4 shrink-0 text-primary/70'
                    }
                  />
                  {snapshot.discussion?.settings?.enabled ? (
                    <span className="truncate text-foreground">
                      <span className="font-semibold text-primary">
                        允许 Dot 相互回应（已开启）
                      </span>
                      <span className="mx-1.5 text-muted-foreground">·</span>
                      <span className="text-muted-foreground">
                        群内 Dot 会按轮依次接力互评
                      </span>
                    </span>
                  ) : (
                    <span className="truncate text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        允许 Dot 相互回应（已关闭）
                      </span>
                      <span className="mx-1.5">·</span>
                      开启后群内 Dot 自动按轮接力讨论与互评
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {snapshot.discussion?.settings?.enabled ? (
                    <button
                      type="button"
                      disabled={!configurable}
                      onClick={() => {
                        const body = buildDiscussionSettings(snapshot, {
                          enabled: false,
                        });
                        void command
                          .submit(
                            `/api/bot-groups/${id}/discussion-settings`,
                            'PATCH',
                            body,
                          )
                          .then(() => finish());
                      }}
                      className="rounded-lg border border-border bg-background/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-50 cursor-pointer"
                    >
                      关闭
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-guide-anchor="group-mutual-reply-enable"
                      aria-label="开启允许 Dot 相互回应"
                      disabled={!configurable}
                      onClick={() => {
                        const body = buildDiscussionSettings(snapshot, {
                          enabled: true,
                          policy: 'relay-v1',
                        });
                        if (
                          !body.coordinator_profile_id ||
                          !body.participant_profile_ids.length
                        ) {
                          setSettingsOpen(true);
                          return;
                        }
                        void command
                          .submit(
                            `/api/bot-groups/${id}/discussion-settings`,
                            'PATCH',
                            body,
                          )
                          .then(() => finish());
                      }}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                    >
                      开启 · 允许 Dot 相互回应
                    </button>
                  )}
                </div>
              </div>
            )}
            {owner &&
            ([
              snapshot.discussion?.current_task,
              ...(snapshot.discussion?.awaiting ?? []).map((item) => item.task),
            ].some((task) =>
              task?.approvals.some(
                (a) => a.state === 'pending' || a.state === 'uncertain',
              ),
            ) ||
              snapshot.discussion?.mcp_sessions?.some((session) =>
                session.mcp_approvals.some(
                  (approval) =>
                    approval.state === 'pending' ||
                    approval.state === 'uncertain',
                ),
              )) ? (
              <button
                type="button"
                className="min-h-11 px-3 text-left text-sm"
                onClick={() => setSettingsOpen(true)}
              >
                讨论需要你的确认 · 查看请求
              </button>
            ) : null}
            <DiscussionActivity
              snapshot={snapshot}
              verified={writable}
              stop={(runId) => {
                void command
                  .submit(
                    `/api/bot-groups/${id}/discussions/${runId}/stop`,
                    'POST',
                    {},
                  )
                  .then(finish);
              }}
            />
            {owner &&
              snapshot.discussion?.work?.some(
                (work) => work.state === 'awaiting_approval',
              ) && (
                <button
                  type="button"
                  className="min-h-11 px-3 text-left text-sm"
                  onClick={() => setSettingsOpen(true)}
                >
                  有后台工作提议 · 查看
                </button>
              )}
            {!settingsOpen && commandFeedback}
            <form
              className="group-composer"
              data-guide-anchor="group-composer"
              onSubmit={(event) => {
                event.preventDefault();
                stick.current = true;
                void send();
              }}
            >
              <MentionComposer
                key={String(actor) + id}
                value={
                  pendingMessage && optimisticMessages.length === 0
                    ? String(command.pending?.body.content ?? '')
                    : draft
                }
                onChange={setDraft}
                mentions={mentions}
                onMentions={setMentions}
                bots={snapshot.members
                  .filter((member) => member.kind === 'bot' && member.available)
                  .map((member) => ({
                    id: member.subject_id,
                    name: member.display_name,
                    bot: memberIdentity(member),
                  }))}
                disabled={!writable}
                onSend={() => {
                  stick.current = true;
                  void send();
                }}
              />
              <button
                data-guide-anchor="group-send-button"
                className="group-send"
                aria-label="发送群聊消息"
                disabled={!writable || !draft.trim()}
              >
                <ArrowUp size={19} />
              </button>
            </form>
            {(editableBotProfiles.length > 0 || teamModelInfo.summary) && (
              <div className="flex flex-wrap items-center gap-2 px-1 pt-1.5">
                {editableBotProfiles.length > 0 && (
                  <button
                    type="button"
                    disabled={thinkingSaving}
                    aria-pressed={teamThinkingOn}
                    aria-label={teamThinkingOn ? '思考 · 开' : '思考 · 关'}
                    title={
                      teamThinkingOn
                        ? '当前已开启团队思考，点击关闭'
                        : '当前已关闭团队思考，点击开启'
                    }
                    onClick={() =>
                      void handleSelectTeamThinkingEffort(
                        teamThinkingOn ? 'off' : 'low',
                      )
                    }
                    className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 cursor-pointer ${
                      teamThinkingOn
                        ? 'border-primary/40 bg-brand-50 font-medium text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-surface-hover hover:text-foreground'
                    }`}
                  >
                    <Brain className="size-3.5 shrink-0" />
                    <span>{teamThinkingOn ? '思考 · 开' : '思考 · 关'}</span>
                  </button>
                )}
                {teamModelInfo.summary && (
                  <span
                    className="inline-flex min-w-0 max-w-[220px] items-center truncate rounded-full border border-border/80 bg-surface px-2.5 py-1 text-[11px] text-muted-foreground"
                    title={teamModelInfo.tooltip}
                  >
                    <span className="truncate">{teamModelInfo.summary}</span>
                  </span>
                )}
              </div>
            )}
          </ConversationDock>
          <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
            <GroupSettingsSheet side={desktop ? 'right' : 'bottom'}>
              <details className="border-b px-4 py-2">
                <summary className="min-h-11 cursor-pointer py-3 text-sm">
                  讨论详情
                </summary>
                <DiscussionActivity
                  detailed
                  stopMember={(runId, profileId, leaseId) => {
                    void command
                      .submit(
                        `/api/bot-groups/${id}/discussions/${runId}/members/${profileId}/stop`,
                        'POST',
                        { lease_id: leaseId },
                      )
                      .then(finish);
                  }}
                  snapshot={snapshot}
                  verified={writable}
                  stop={(runId) => {
                    void command
                      .submit(
                        `/api/bot-groups/${id}/discussions/${runId}/stop`,
                        'POST',
                        {},
                      )
                      .then(finish);
                  }}
                />
              </details>
              {handoffsEnabled && owner && (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label="发送消息时让 Dot 回复"
                    checked={dispatch}
                    disabled={!writable}
                    onChange={(event) => setDispatch(event.target.checked)}
                  />
                  {snapshot.discussion?.settings?.enabled
                    ? '发送消息时让 Dot 一起讨论'
                    : '发送消息时让 Dot 回复'}
                </label>
              )}
              {(command.error || command.pending) && (
                <div
                  className="space-y-3 px-4 py-3 text-sm"
                  aria-label="群聊操作反馈"
                >
                  {commandFeedback}
                </div>
              )}
              {owner &&
                [
                  snapshot.discussion?.current_task,
                  ...(snapshot.discussion?.awaiting ?? []).map(
                    (item) => item.task,
                  ),
                ]
                  .filter((task): task is NonNullable<typeof task> => !!task)
                  .map((task) => (
                    <DurableApprovals
                      key={task.session_id}
                      jid={task.workspace_jid}
                      sessionId={task.session_id}
                      rows={task.approvals}
                      refresh={async () => {
                        refresh();
                      }}
                    />
                  ))}
              {owner && !!snapshot.discussion?.mcp_sessions?.length && (
                <details className="border-b px-4 py-2">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm">
                    Dot 外部工具授权
                  </summary>
                  <div className="space-y-4 pb-4">
                    {snapshot.discussion.mcp_sessions.map((session) => (
                      <div
                        key={session.session_id}
                        className="rounded-lg border p-3"
                      >
                        <p className="mb-2 text-sm font-medium">
                          {snapshot.members.find(
                            (member) =>
                              member.subject_id === session.profile_id,
                          )?.display_name ?? session.profile_id}
                        </p>
                        <SessionMcpTools
                          jid={session.workspace_jid}
                          sessionId={session.session_id}
                          rows={session.mcp_approvals}
                          canConsent={session.can_consent}
                          isGroup
                          refresh={async () => {
                            refresh();
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </details>
              )}
              <DiscussionWorkPanel
                snapshot={snapshot}
                verified={configurable}
                decide={(work, decision) =>
                  post(
                    `/api/bot-groups/${id}/discussion-work/${work.id}/decision`,
                    {
                      expected_revision: work.revision,
                      proposal_digest: work.proposal_digest,
                      decision,
                    },
                  )
                }
              />
              <details open className="px-4 py-2">
                <summary className="cursor-pointer font-medium">
                  成员与范围
                </summary>
                <p className="my-3 text-xs text-muted-foreground">
                  邀请已有 Dot
                  即可参与群聊。普通对话无需逐个设置范围或模型授权。
                </p>
                <ul className="space-y-3">
                  {snapshot.members.map((member) => (
                    <li
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                    >
                      <div>
                        <p>
                          {member.kind === 'bot' && (
                            <BotIdentityAvatar
                              bot={memberIdentity(member)}
                              state={botWorkAvatarState(
                                snapshot.handoffs,
                                member.subject_id,
                                verified && member.available,
                              )}
                              size="xs"
                            />
                          )}
                          {member.display_name} ·{' '}
                          {member.kind === 'bot'
                            ? 'Bot'
                            : member.role === 'owner'
                              ? '群主'
                              : member.role === 'moderator'
                                ? '管理员'
                                : '成员'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {member.state === 'active'
                            ? member.available
                              ? '可用'
                              : '当前不可用'
                            : member.state === 'disabled'
                              ? '已停用'
                              : '已移除'}
                          {member.kind === 'bot' &&
                          member.state === 'active' &&
                          member.available
                            ? member.can_execute
                              ? ' · 基础对话已就绪'
                              : ' · 模型待准备'
                            : ''}
                        </p>
                      </div>
                      {member.role !== 'owner' &&
                        (owner ||
                          (moderator &&
                            member.kind === 'user' &&
                            member.role === 'member')) && (
                          <div className="flex flex-wrap gap-2">
                            {member.state === 'active' ? (
                              <>
                                <button
                                  className={button}
                                  disabled={!configurable}
                                  onClick={() =>
                                    void mutate(
                                      `/api/bot-groups/${id}/members/${member.id}`,
                                      {
                                        expected_revision: snapshot.revision,
                                        state: 'disabled',
                                      },
                                    )
                                  }
                                  aria-label={'停用 ' + member.display_name}
                                >
                                  停用
                                </button>
                                <button
                                  className={button}
                                  disabled={!configurable}
                                  onClick={() =>
                                    void mutate(
                                      `/api/bot-groups/${id}/members/${member.id}`,
                                      {
                                        expected_revision: snapshot.revision,
                                        state: 'removed',
                                      },
                                    )
                                  }
                                  aria-label={'移除 ' + member.display_name}
                                >
                                  移除
                                </button>
                              </>
                            ) : (
                              owner && (
                                <button
                                  className={button}
                                  disabled={!writable}
                                  onClick={() =>
                                    void mutate(
                                      `/api/bot-groups/${id}/members/${member.id}`,
                                      {
                                        expected_revision: snapshot.revision,
                                        state: 'active',
                                      },
                                    )
                                  }
                                  aria-label={'启用 ' + member.display_name}
                                >
                                  启用
                                </button>
                              )
                            )}
                            {owner &&
                              member.kind === 'bot' &&
                              member.state !== 'removed' && (
                                <details>
                                  <summary className="min-h-11 cursor-pointer py-3 text-xs">
                                    高级执行设置
                                  </summary>
                                  <label className="text-xs">
                                    范围
                                    <select
                                      aria-label={
                                        '工作区范围 ' + member.display_name
                                      }
                                      className={control + ' ml-2'}
                                      value={member.scope_workspace_jid ?? ''}
                                      disabled={!writable}
                                      onChange={(event) =>
                                        void mutate(
                                          `/api/bot-groups/${id}/members/${member.id}`,
                                          {
                                            expected_revision:
                                              snapshot.revision,
                                            scope_workspace_jid:
                                              event.target.value || null,
                                          },
                                        )
                                      }
                                    >
                                      <option value="">未配置</option>
                                      {options.workspaces
                                        .filter(
                                          (w) =>
                                            w.profile_id === member.subject_id,
                                        )
                                        .map((w) => (
                                          <option key={w.jid} value={w.jid}>
                                            {w.name}
                                          </option>
                                        ))}
                                    </select>
                                  </label>
                                </details>
                              )}
                            {owner &&
                              member.kind === 'user' &&
                              member.state === 'active' && (
                                <button
                                  className={button}
                                  disabled={!writable}
                                  onClick={() =>
                                    void mutate(
                                      `/api/bot-groups/${id}/members/${member.id}`,
                                      {
                                        expected_revision: snapshot.revision,
                                        role:
                                          member.role === 'moderator'
                                            ? 'member'
                                            : 'moderator',
                                      },
                                    )
                                  }
                                >
                                  {member.role === 'moderator'
                                    ? '设为成员'
                                    : '设为管理员'}
                                </button>
                              )}
                          </div>
                        )}
                    </li>
                  ))}
                </ul>
                {moderator && (
                  <form
                    className="mt-4 flex flex-wrap gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const reply = await command.submit(
                        `/api/bot-groups/${id}/members`,
                        'POST',
                        {
                          kind: 'user',
                          username,
                          role,
                          expected_revision: snapshot.revision,
                        },
                      );
                      if (reply) setUsername('');
                      finish();
                    }}
                  >
                    <input
                      aria-label="邀请用户名"
                      className={control}
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      required
                      minLength={3}
                      maxLength={32}
                      disabled={!writable}
                    />
                    <select
                      aria-label="邀请成员角色"
                      className={control}
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                      disabled={!owner || !writable}
                    >
                      <option value="member">成员</option>
                      {owner && <option value="moderator">管理员</option>}
                    </select>
                    <button
                      className={button}
                      disabled={!writable || !username.trim()}
                    >
                      邀请用户
                    </button>
                  </form>
                )}
                {owner && (
                  <form
                    className="mt-4 flex flex-wrap gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      const reply = await command.submit(
                        `/api/bot-groups/${id}/members`,
                        'POST',
                        {
                          kind: 'bot',
                          profile_id: profileId,
                          scope_workspace_jid: scope || null,
                          expected_revision: snapshot.revision,
                        },
                      );
                      if (reply) {
                        setProfileId('');
                        setScope('');
                      }
                      finish();
                    }}
                  >
                    <select
                      aria-label="添加 Bot"
                      className={control}
                      value={profileId}
                      onChange={(event) => {
                        setProfileId(event.target.value);
                        setScope('');
                      }}
                      disabled={!writable}
                    >
                      <option value="">选择已有 Bot</option>
                      {options.profiles
                        .filter(
                          (profile) =>
                            !snapshot.members.some(
                              (m) =>
                                m.kind === 'bot' && m.subject_id === profile.id,
                            ),
                        )
                        .map((profile) => (
                          <option key={profile.id} value={profile.id}>
                            {profile.name}
                          </option>
                        ))}
                    </select>
                    <details>
                      <summary className="min-h-11 cursor-pointer py-3 text-xs">
                        高级选项
                      </summary>
                      <select
                        aria-label="新增 Bot 范围"
                        className={control}
                        value={scope}
                        onChange={(event) => setScope(event.target.value)}
                        disabled={!writable}
                      >
                        <option value="">暂不配置范围</option>
                        {options.workspaces
                          .filter((w) => w.profile_id === profileId)
                          .map((w) => (
                            <option key={w.jid} value={w.jid}>
                              {w.name}
                            </option>
                          ))}
                      </select>
                    </details>
                    <button
                      className={button}
                      disabled={!writable || !profileId}
                    >
                      添加已有 Bot
                    </button>
                  </form>
                )}
              </details>
              {owner && handoffsEnabled && (
                <details className="px-4 py-2">
                  <summary
                    aria-label="讨论方式"
                    className="min-h-11 cursor-pointer py-3 text-sm font-medium"
                  >
                    讨论方式
                  </summary>
                  <DiscussionSettingsForm
                    snapshot={snapshot}
                    verified={configurable}
                    save={async (body) => {
                      const result = await command.submit(
                        `/api/bot-groups/${id}/discussion-settings`,
                        'PATCH',
                        body,
                      );
                      finish();
                      return result;
                    }}
                  />
                </details>
              )}
              <details className="py-3 text-xs text-muted-foreground">
                <summary className="min-h-11 cursor-pointer py-3">
                  查看同步详情
                </summary>
                版本 {snapshot.revision} · 序号 {snapshot.last_seq}
              </details>
              {(handoffsEnabled || !!snapshot.handoffs?.length) && (
                <GroupExecutions
                  snapshot={snapshot}
                  showTasks={false}
                  verified={configurable}
                  enabled={handoffsEnabled}
                  cloudEnabled={cloudHandoffsEnabled}
                  cloudApprovalsEnabled={cloudApprovalsEnabled}
                  cloudDevicesEnabled={cloudDevicesEnabled}
                  post={async (path, body) => {
                    const reply = await command.submit(path, 'POST', body);
                    finish();
                    return reply;
                  }}
                />
              )}
              {owner && (
                <form
                  className="flex flex-wrap gap-2 rounded-xl border p-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const reply = await mutate(`/api/bot-groups/${id}`, {
                      expected_revision: snapshot.revision,
                      name: rename.trim() || snapshot.group.name,
                      description,
                    });
                    if (reply) {
                      setRename('');
                      setDescription('');
                    }
                  }}
                >
                  <input
                    aria-label="新群聊名称"
                    placeholder={snapshot.group.name}
                    value={rename}
                    maxLength={100}
                    onChange={(event) => setRename(event.target.value)}
                    className={control}
                    disabled={!writable}
                  />
                  <input
                    aria-label="群聊说明"
                    placeholder="更新群聊说明"
                    value={description}
                    maxLength={1000}
                    onChange={(event) => setDescription(event.target.value)}
                    className={control}
                    disabled={!writable}
                  />
                  <button
                    className={button}
                    disabled={!writable || (!rename.trim() && !description)}
                  >
                    更新群聊信息
                  </button>
                </form>
              )}
              {owner && snapshot.group.state === 'active' && (
                <button
                  className={button}
                  disabled={!configurable}
                  onClick={() =>
                    void mutate(`/api/bot-groups/${id}`, {
                      expected_revision: snapshot.revision,
                      state: 'archived',
                    })
                  }
                >
                  归档群聊
                </button>
              )}
            </GroupSettingsSheet>
          </Sheet>
        </>
      )}
      {!snapshot && commandFeedback}
    </main>
  );
}

function GroupMessageBody({
  message,
  snapshot,
}: {
  message: BotGroupMessage;
  snapshot: BotGroupSnapshot;
}) {
  const origin = snapshot.handoffs?.find(
    (task) => task.source_message_id === message.id && task.goal_id,
  );
  if (origin) {
    try {
      const value = JSON.parse(message.content) as {
        kind?: string;
        goal?: { objective?: unknown; next_action?: unknown };
      };
      if (
        value.kind === 'goal_team_step' &&
        typeof value.goal?.objective === 'string'
      )
        return (
          <div className="space-y-2">
            <p className="font-medium">协调员安排了团队任务</p>
            <p className="break-words">{value.goal.objective}</p>
            <p className="text-sm text-muted-foreground">
              交给{' '}
              {snapshot.members.find(
                (member) => member.subject_id === origin.target_bot_id,
              )?.display_name ?? 'Bot'}{' '}
              推进，成果由服务端核对。
            </p>
            <details className="text-xs text-muted-foreground">
              <summary className="min-h-11 cursor-pointer py-3">
                查看任务约定
              </summary>
              <pre className="whitespace-pre-wrap break-words">
                {message.content}
              </pre>
            </details>
          </div>
        );
    } catch {
      /* Historical and ordinary messages retain their original text. */
    }
  }
  return (
    <ConversationMessageBody
      content={message.content}
      bot={message.author_kind === 'bot'}
      mentions={message.mentions.map((id) => ({
        id,
        name:
          snapshot.members.find(
            (member) => member.kind === 'bot' && member.subject_id === id,
          )?.display_name ?? '历史 Dot',
      }))}
    />
  );
}
