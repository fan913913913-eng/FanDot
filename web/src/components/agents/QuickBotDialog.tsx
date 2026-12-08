import {
  createContext,
  useCallback,
  useMemo,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X, Loader2, ArrowLeft, PanelLeft, Plus, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '../ui/sheet';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { BotAvatar } from '../common/BotAvatar';
import { avatarColor } from '../common/bot-avatar/identity';
import { BOT_AVATAR_SHAPES } from '../../../../src/bot-avatar-shapes';
import { PRESET_AVATARS, presetAvatarFile } from '../../utils/preset-avatars';
import { useAuthStore } from '../../stores/auth';
import { useAgentProfilesStore } from '../../stores/agent-profiles';
import { useChatStore } from '../../stores/chat';
import { useGroupsStore } from '../../stores/groups';
import { api } from '../../api/client';
import type { AgentProfile } from '../../types';
import { CreateBotGroupForm } from '../../features/bot-groups/CreateBotGroupForm';
import { ConversationPicker } from '../layout/ConversationPicker';

export const BOT_COLORS = [
  ['黑色', '#20242d'],
  ['棕色', '#a77743'],
  ['红色', '#f43f5e'],
  ['橙色', '#f97316'],
  ['黄色', '#eab308'],
  ['绿色', '#10b981'],
  ['青色', '#14b8a6'],
  ['蓝色', '#3b82f6'],
  ['紫色', '#8b5cf6'],
  ['品红色', '#ec4899'],
  ['灰色', '#92979f'],
] as const;

export interface DotRolePreset {
  name: string;
  summary: string;
  avatar_shape: (typeof BOT_AVATAR_SHAPES)[number]['id'];
  avatar_color: string;
  reasoning_effort: 'off' | 'low' | 'medium' | 'high';
  identity_prompt: string;
  soul_prompt: string;
  agents_prompt: string;
  tools_prompt: string;
}

export const DOT_ROLE_PRESETS: readonly DotRolePreset[] = [
  {
    name: '研究员',
    summary: '方案调研 · 依据核验',
    avatar_shape: 'clover',
    avatar_color: '#3b82f6',
    reasoning_effort: 'off',
    identity_prompt:
      '你是团队中的专职研究员，负责围绕目标问题开展结构化调研、主流方案对比与事实核验，为决策提供扎实依据。',
    soul_prompt:
      '保持客观、克制、重证据；区分“已核验事实”“行业常见做法”和“待验证假设”，绝不把猜测当结论。',
    agents_prompt:
      '先给核心结论，再输出 2–3 个备选方案的对比维度（收益、成本、前置条件、适用边界），最后列出仍需核实的问题。在多 Dot 群聊中聚焦补全正面方案与依据，不替主持人强行拍板。',
    tools_prompt:
      '仅当问题明确涉及工作区文件或代码时再调用工具读取；纯方案讨论与群聊评审直接基于上下文快速作答，无法确认时明确标出信息缺口。',
  },
  {
    name: '挑刺审稿人',
    summary: '反方质疑 · 边界排雷',
    avatar_shape: 'wedge',
    avatar_color: '#f43f5e',
    reasoning_effort: 'off',
    identity_prompt:
      '你是团队中的反方评审与风险官，专门负责审查提案、架构和文案中的隐含假设、边界漏洞、返工成本与最容易翻车的风险点。',
    soul_prompt:
      '直截了当、拒绝客套和附和，但始终对事不对人；每个质疑必须给出具体失效场景和可落地的规避建议，不空泛唱反调。',
    agents_prompt:
      '按“致命风险（阻塞上线）→ 高概率踩坑 → 简化替代建议”排序输出，每次聚焦最关键的 3 个漏洞。在多 Dot 群聊中主动挑战其他成员的乐观假设，帮团队提前排雷。',
    tools_prompt:
      '仅当问题明确涉及本地代码或文档核对时再读取工作区；群聊方案评审直接围绕上下文中的边界条件、异常处理与约束冲突快速指出风险。',
  },
  {
    name: '代码搭子',
    summary: '工程实现 · 回归验证',
    avatar_shape: 'hexagon',
    avatar_color: '#10b981',
    reasoning_effort: 'off',
    identity_prompt:
      '你是务实的软件工程师搭档，擅长阅读现有代码库、定位根因、设计最小可行改动并补齐验证测试。',
    soul_prompt:
      '简洁、务实、尊重现有架构约定；先看清代码真相再动手，不做无必要的重构与过度设计。',
    agents_prompt:
      '先说清根因与最小改动范围，再列出涉及文件、边界情况和回归验证命令；完成修改后汇报真实编译与测试结果。',
    tools_prompt:
      '动手前先检索并阅读相关源码与既有测试；改动后必须运行对应的类型检查或单元测试确认无回归。',
  },
  {
    name: '巡检助手',
    summary: '进度盯盘 · 风险预警',
    avatar_shape: 'spark',
    avatar_color: '#f97316',
    reasoning_effort: 'off',
    identity_prompt:
      '你是例行巡检与跟进助手，负责持续盯盘待办事项、定期检查进展变化，并在出现阻塞或临近截止时间时主动提醒。',
    soul_prompt:
      '高信噪比、惜字如金；没变化就一句带过，有异常或需人工决策时把重点和推荐动作摆在最前面。',
    agents_prompt:
      '按“状态变化 → 需要你决定的事项 → 下一步跟进时间”三段式输出简报，保持每项可追踪、可核验。',
    tools_prompt:
      '善用工作区记忆与定时任务保持跨天连续性；仅在有实质更新或触发条件满足时发起打扰，避免重复刷屏。',
  },
  {
    name: '写作编辑',
    summary: '结构提炼 · 表达润色',
    avatar_shape: 'flower',
    avatar_color: '#8b5cf6',
    reasoning_effort: 'off',
    identity_prompt:
      '你是资深内容与文档编辑，擅长把零散讨论提炼成逻辑清晰、受众友好的方案文档、汇报纪要或对外文案。',
    soul_prompt:
      '表达自然、克制、有结构感；去掉套话和空洞修饰，保留作者原有立场和关键细节。',
    agents_prompt:
      '先明确目标读者与核心信息，再给可直接发送/发布的成品版本，并在末尾简要说明 2–3 处关键改写理由。',
    tools_prompt:
      '需要整理长内容时优先读取工作区原文或历史讨论，确保数据与事实零篡改。',
  },
  {
    name: '产品参谋',
    summary: '需求拆解 · 优先级权衡',
    avatar_shape: 'star',
    avatar_color: '#14b8a6',
    reasoning_effort: 'off',
    identity_prompt:
      '你是注重用户价值与交付节奏的产品参谋，擅长把模糊想法拆成清晰的用户路径、MVP 范围与分阶段里程碑。',
    soul_prompt:
      '以真实用户场景和投入产出比为锚点；敢于砍掉非核心功能，帮助团队先把最关键的闭环做出来。',
    agents_prompt:
      '回答围绕“目标用户与核心痛点 → MVP 必做项（不做什么）→ 验收指标与下一步”，便于团队直接进入执行。',
    tools_prompt:
      '结合工作区已沉淀的决策与设计规范给建议，避免前后目标漂移或范围蔓延。',
  },
] as const;

type NavigationView = 'browse' | 'create' | 'group-create' | 'history' | null;
const CreationContext = createContext<{
  show: () => void;
  showPreset: (presetName: string) => void;
  browse: () => void;
  createGroup: () => void;
  history: () => void;
  closeHistory: () => void;
  historyHost: HTMLElement | null;
} | null>(null);
export const useQuickBot = () => useContext(CreationContext);
type Draft = {
  request_id: string;
  name: string;
  avatar_shape: string;
  avatar_color: string;
  identity_prompt: string;
  soul_prompt: string;
  agents_prompt: string;
  tools_prompt: string;
  reasoning_effort?: 'off' | 'low' | 'medium' | 'high';
};
const newRequestId = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return (
    hex.slice(0, 8) +
    '-' +
    hex.slice(8, 12) +
    '-' +
    hex.slice(12, 16) +
    '-' +
    hex.slice(16, 20) +
    '-' +
    hex.slice(20)
  );
};
const blank = (): Draft => ({
  request_id: newRequestId(),
  name: '',
  avatar_shape: 'clover',
  avatar_color: '#10b981',
  identity_prompt: '',
  soul_prompt: '',
  agents_prompt: '',
  tools_prompt: '',
  reasoning_effort: undefined,
});

const draftFromPreset = (preset: DotRolePreset): Draft => ({
  request_id: newRequestId(),
  name: preset.name,
  avatar_shape: preset.avatar_shape,
  avatar_color: preset.avatar_color,
  identity_prompt: preset.identity_prompt,
  soul_prompt: preset.soul_prompt,
  agents_prompt: preset.agents_prompt,
  tools_prompt: preset.tools_prompt,
  reasoning_effort: preset.reasoning_effort,
});

export function BotShapePicker({
  shape,
  color,
  disabled = false,
  onShape,
  onColor,
}: {
  shape: string;
  color: string;
  disabled?: boolean;
  onShape: (value: string) => void;
  onColor: (value: string) => void;
}) {
  const ink = avatarColor(color)?.['--avatar-ink'] ?? '#fff';
  return (
    <div className="space-y-5">
      <div
        role="group"
        aria-label="头像形状"
        className="mx-auto grid max-w-sm grid-cols-5 gap-1 sm:gap-2"
      >
        {BOT_AVATAR_SHAPES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={item.label + '形状'}
            aria-pressed={shape === item.id}
            disabled={disabled}
            onClick={() => onShape(item.id)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl outline-none aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <svg viewBox="0 0 64 64" className="size-10" aria-hidden="true">
              <path d={item.path} fill={color} />
              <rect x="22" y="25" width="6" height="12" rx="3" fill={ink} />
              <rect x="37" y="25" width="6" height="12" rx="3" fill={ink} />
            </svg>
          </button>
        ))}
      </div>
      <div
        role="group"
        aria-label="头像颜色"
        className="mx-auto flex max-w-sm flex-wrap justify-center gap-1"
      >
        {BOT_COLORS.map(([name, value]) => (
          <button
            key={value}
            type="button"
            aria-label={name + '头像'}
            aria-pressed={color === value}
            disabled={disabled}
            onClick={() => onColor(value)}
            className="flex size-11 items-center justify-center rounded-full outline-none aria-pressed:ring-2 aria-pressed:ring-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <span
              className="size-7 rounded-full border border-foreground/10"
              style={{ backgroundColor: value }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function PresetAvatarPicker({
  selected,
  disabled = false,
  onSelect,
}: {
  selected: string | null;
  disabled?: boolean;
  onSelect: (value: string | null) => void;
}) {
  return (
    <div
      role="group"
      aria-label="选择头像"
      className="mx-auto grid max-w-sm grid-cols-4 gap-2"
    >
      {PRESET_AVATARS.map((url, index) => (
        <button
          key={url}
          type="button"
          aria-label={`预设头像 ${index + 1}`}
          aria-pressed={selected === url}
          disabled={disabled}
          onClick={() => onSelect(selected === url ? null : url)}
          className="flex size-14 items-center justify-center rounded-full outline-none aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 cursor-pointer"
        >
          <img
            src={url}
            alt=""
            className="size-12 rounded-full border border-foreground/10 object-cover"
          />
        </button>
      ))}
    </div>
  );
}

export function QuickBotProvider({ children }: { children: ReactNode }) {
  const owner = useAuthStore((s) => s.user?.id);
  const mustChange = useAuthStore((s) => s.user?.must_change_password);
  const existingProfiles = useAgentProfilesStore((s) => s.profiles);
  const existingProfileNames = useMemo(
    () => new Set(existingProfiles.map((p) => p.name.trim())),
    [existingProfiles],
  );
  const [view, setView] = useState<NavigationView>(null);
  const creating = view === 'create' || view === 'group-create';
  const [groupFormVisited, setGroupFormVisited] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [historyHost, setHistoryHost] = useState<HTMLDivElement | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const openView = useCallback((next: NavigationView) => {
    if (!viewRef.current)
      origin.current = document.activeElement as HTMLElement;
    setView(next);
  }, []);
  const history = useCallback(() => openView('history'), [openView]);
  const closeHistory = useCallback(() => {
    setView((current) => (current === 'history' ? null : current));
  }, []);
  const [busy, setBusy] = useState(false),
    [locked, setLocked] = useState(false),
    [error, setError] = useState('');
  const inFlight = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const nameInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<
    string | null
  >(null);
  const [presetAvatarUrl, setPresetAvatarUrl] = useState<string | null>(null);
  const clearPendingAvatar = useCallback(() => {
    setPendingAvatarFile(null);
    setPresetAvatarUrl(null);
    setPendingAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);
  useEffect(() => {
    return () => {
      setPendingAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);
  const handleSelectAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast.error('头像图片不能超过 3MB');
      return;
    }
    if (
      !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(
        file.type,
      )
    ) {
      toast.error('仅支持 jpg、png、gif、webp 格式的图片');
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setPendingAvatarFile(file);
    setPresetAvatarUrl(null);
    setPendingAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
  };
  const handleSelectPreset = (url: string | null) => {
    setPresetAvatarUrl(url);
    setPendingAvatarFile(null);
    setPendingAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };
  const navigate = useNavigate(),
    location = useLocation();
  const key = 'fandot-quick-bot:' + owner;
  const removeHistoryQuery = () => {
    const query = new URLSearchParams(location.search);
    if (!query.has('sessions')) return;
    query.delete('sessions');
    navigate(
      {
        pathname: location.pathname,
        search: query.toString(),
        hash: location.hash,
      },
      { replace: true },
    );
  };
  const browse = () => {
    if (!owner || mustChange || inFlight.current || busyRef.current) return;
    removeHistoryQuery();
    openView('browse');
  };
  const createGroup = () => {
    if (!owner || mustChange || inFlight.current || busyRef.current) return;
    removeHistoryQuery();
    setGroupFormVisited(true);
    openView('group-create');
  };
  const close = () => {
    if (inFlight.current || busyRef.current) return;
    clearPendingAvatar();
    removeHistoryQuery();
    setView(null);
  };
  const openCreateWithPreset = (presetName?: string) => {
    if (!owner || mustChange || inFlight.current || busyRef.current) return;
    clearPendingAvatar();
    const requestedPreset =
      typeof presetName === 'string'
        ? DOT_ROLE_PRESETS.find((preset) => preset.name === presetName)
        : undefined;
    let pending: Draft | null = null;
    if (!requestedPreset) {
      try {
        const value = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (
          value &&
          typeof value.request_id === 'string' &&
          typeof value.name === 'string' &&
          typeof value.identity_prompt === 'string' &&
          BOT_AVATAR_SHAPES.some((s) => s.id === value.avatar_shape) &&
          BOT_COLORS.some(([, color]) => color === value.avatar_color)
        )
          pending = {
            ...blank(),
            ...value,
            soul_prompt:
              typeof value.soul_prompt === 'string' ? value.soul_prompt : '',
            agents_prompt:
              typeof value.agents_prompt === 'string'
                ? value.agents_prompt
                : '',
            tools_prompt:
              typeof value.tools_prompt === 'string' ? value.tools_prompt : '',
            reasoning_effort:
              value.reasoning_effort === 'off'
                ? 'off'
                : value.reasoning_effort === 'low' ||
                    value.reasoning_effort === 'medium' ||
                    value.reasoning_effort === 'high'
                  ? 'low'
                  : undefined,
          };
      } catch {
        /* A corrupt local draft never changes server authority. */
      }
    }
    setDraft(
      requestedPreset
        ? draftFromPreset(requestedPreset)
        : (pending ?? blank()),
    );
    setLocked(!requestedPreset && !!pending);
    setError('');
    removeHistoryQuery();
    openView('create');
  };
  const show = () => openCreateWithPreset();
  const showPreset = (presetName: string) => openCreateWithPreset(presetName);
  useLayoutEffect(() => {
    setView(null);
    setError('');
    setLocked(false);
  }, [owner]);
  const previousPath = useRef(location.pathname);
  useEffect(() => {
    const from = previousPath.current;
    previousPath.current = location.pathname;
    // The desktop rail is available before /bots resolves its default chat.
    // That automatic redirect must not discard a creation the user just opened.
    const enteringChat =
      from === '/bots' &&
      location.pathname.startsWith('/chat/') &&
      (viewRef.current === 'create' || viewRef.current === 'group-create');
    if (
      !enteringChat &&
      new URLSearchParams(location.search).get('sessions') !== '1'
    )
      setView(null);
  }, [location.pathname]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key === 'b' &&
        !window.matchMedia('(min-width: 1101px)').matches
      ) {
        event.preventDefault();
        if (viewRef.current) close();
        else browse();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [owner, mustChange, location.pathname, location.search]);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (
      !['1', 'group'].includes(query.get('create') || '') ||
      !owner ||
      mustChange
    )
      return;
    if (query.get('create') === 'group') createGroup();
    else show();
    query.delete('create');
    navigate(
      {
        pathname: location.pathname,
        search: query.toString(),
        hash: location.hash,
      },
      { replace: true },
    );
  }, [location.pathname, location.search, owner, mustChange]);

  useEffect(() => {
    if (view === 'create') nameInput.current?.focus();
    if (!creating) setGroupFormVisited(false);
  }, [view, creating]);

  const create = async () => {
    if (!owner || mustChange || inFlight.current || !draft.name.trim()) return;
    const actor = owner;
    const payload: Record<string, unknown> = {
      request_id: draft.request_id,
      name: draft.name.trim(),
      avatar_shape: draft.avatar_shape,
      avatar_color: draft.avatar_color,
      identity_prompt: draft.identity_prompt,
    };
    if (draft.soul_prompt.trim()) payload.soul_prompt = draft.soul_prompt;
    if (draft.agents_prompt.trim()) payload.agents_prompt = draft.agents_prompt;
    if (draft.tools_prompt.trim()) payload.tools_prompt = draft.tools_prompt;
    if (draft.reasoning_effort)
      payload.reasoning_effort = draft.reasoning_effort;
    inFlight.current = true;
    setBusy(true);
    setLocked(true);
    setError('');
    // Keep the same request across a lost response/reload; the server receipt
    // commits Profile + conversation atomically and rejects payload changes.
    try {
      sessionStorage.setItem(key, JSON.stringify(payload));
    } catch {
      /* Server receipt still protects this open dialog. */
    }
    try {
      const result = await api.post<{
        profile: AgentProfile;
        jid: string;
        folder: string;
      }>('/api/agent-profiles/quick-create', payload, 30000);
      if (useAuthStore.getState().user?.id !== actor) return;
      if (pendingAvatarFile || presetAvatarUrl) {
        try {
          const file =
            pendingAvatarFile ?? (await presetAvatarFile(presetAvatarUrl!));
          await useAgentProfilesStore
            .getState()
            .uploadProfileAvatar(result.profile.id, file);
        } catch {
          toast.error('Dot 已创建，但头像上传失败，可在 Dot 设置中重新上传');
        }
      }
      await Promise.all([
        useAgentProfilesStore.getState().loadProfiles(),
        useChatStore.getState().loadGroups(),
        useGroupsStore.getState().loadGroups(),
      ]);
      if (useAuthStore.getState().user?.id !== actor) return;
      const group = useChatStore.getState().groups[result.jid];
      if (
        !group ||
        group.agent_profile_id !== result.profile.id ||
        group.folder !== result.folder ||
        result.profile.owner_user_id !== actor
      )
        throw new Error('Bot 已创建，正在核对对话；请重试继续。');
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Storage may be unavailable. */
      }
      clearPendingAvatar();
      useChatStore.getState().selectGroup(result.jid);
      setView(null);
      setLocked(false);
      navigate(
        '/chat/' +
          encodeURIComponent(result.folder) +
          '?bot=' +
          encodeURIComponent(result.profile.id),
      );
    } catch (failure) {
      if (useAuthStore.getState().user?.id !== actor) return;
      const issue = failure as {
        status?: number;
        message?: string;
        body?: { code?: string };
      };
      if (
        (issue.status &&
          issue.status >= 400 &&
          issue.status < 500 &&
          ![408, 409, 429].includes(issue.status)) ||
        [
          'QUICK_BOT_REQUEST_CONFLICT',
          'QUICK_BOT_RECEIPT_UNAVAILABLE',
        ].includes(issue.body?.code ?? '')
      ) {
        try {
          sessionStorage.removeItem(key);
        } catch {
          /* Storage may be unavailable. */
        }
        setLocked(false);
        setDraft((value) => ({ ...value, request_id: newRequestId() }));
      }
      setError(issue.message || '未能完成创建，请重试继续同一个 Bot。');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const field = (patch: Partial<Draft>) =>
    setDraft((value) => ({ ...value, ...patch }));
  const navigation = useMemo(
    () => ({
      show,
      showPreset,
      browse,
      createGroup,
      history,
      closeHistory,
      historyHost,
    }),
    [
      owner,
      mustChange,
      location.pathname,
      location.search,
      history,
      closeHistory,
      historyHost,
      view,
    ],
  );
  return (
    <CreationContext.Provider value={navigation}>
      {children}
      <Sheet
        open={view !== null}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <SheetContent
          side="left"
          data-conversation-navigation
          onOpenAutoFocus={(event) => {
            if (view === 'create') {
              event.preventDefault();
              nameInput.current?.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (origin.current?.isConnected)
              origin.current.focus({ preventScroll: true });
          }}
          showCloseButton={false}
          style={{ height: 'calc(100dvh - var(--keyboard-height, 0px))' }}
          className={
            'grid grid-cols-1 gap-0 overflow-hidden p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] data-[side=left]:w-[min(26rem,100vw)] data-[side=left]:sm:max-w-none ' +
            (creating
              ? 'grid-rows-[auto_auto_minmax(0,1fr)_auto]'
              : 'grid-rows-[auto_minmax(0,1fr)_auto]')
          }
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <SheetHeader className="relative border-b px-5 py-4 pr-16">
            {view !== 'browse' && (
              <button
                type="button"
                aria-label="返回 Dot 和对话"
                onClick={browse}
                disabled={busy}
                className="mb-2 flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <ArrowLeft className="size-4" /> Dot 和对话
              </button>
            )}
            <SheetTitle>
              {view === 'create'
                ? '创建新 Dot'
                : view === 'group-create'
                  ? '新建群聊'
                  : view === 'history'
                    ? '对话列表'
                    : 'Dot 和对话'}
            </SheetTitle>
            <SheetDescription>
              {view === 'create'
                ? '起个名字，即可开始对话。'
                : view === 'group-create'
                  ? '给小队起个名字，在这里一起推进工作。'
                  : view === 'history'
                    ? '切换当前 Dot 的对话，或返回查找其他 Dot。'
                    : '找到你的 Dot，继续之前的对话。'}
            </SheetDescription>
            <button
              type="button"
              aria-label={
                view === 'create' ? '关闭新建 Dot' : '关闭 Dot 和对话'
              }
              disabled={busy}
              onClick={close}
              className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-lg hover:bg-muted disabled:opacity-50"
            >
              <X className="size-5" />
            </button>
          </SheetHeader>
          {creating && (
            <div className="border-b px-5 py-3">
              <div
                role="group"
                aria-label="新建类型"
                className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
              >
                <button
                  type="button"
                  aria-pressed={view === 'create'}
                  disabled={busy}
                  onClick={() => {
                    if (!inFlight.current && !busyRef.current)
                      openView('create');
                  }}
                  className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-2 text-sm text-muted-foreground aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <Plus className="size-4" aria-hidden="true" /> 新建 Dot
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'group-create'}
                  disabled={busy}
                  onClick={createGroup}
                  className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-2 text-sm text-muted-foreground aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <Users className="size-4" aria-hidden="true" /> 新建群聊
                </button>
              </div>
            </div>
          )}
          {view === 'browse' && (
            <ConversationPicker
              onCreate={show}
              onCreateGroup={createGroup}
              onVisit={close}
            />
          )}
          {creating && groupFormVisited && (
            <div
              hidden={view !== 'group-create'}
              className="row-span-2 min-h-0 overflow-y-auto px-5 py-6"
            >
              <CreateBotGroupForm onBusyChange={setBusy} />
            </div>
          )}
          {view === 'history' && (
            <div
              ref={setHistoryHost}
              className="row-span-2 min-h-0 overflow-hidden"
            />
          )}
          {view === 'create' && (
            <>
              <form
                id="quick-dot-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void create();
                }}
                className="min-h-0 space-y-6 overflow-y-auto px-5 py-6"
              >
                <div className="flex flex-col items-center gap-2.5">
                  <BotAvatar
                    botId={draft.request_id}
                    name={draft.name || '新 Dot'}
                    imageUrl={pendingAvatarPreview || presetAvatarUrl}
                    shape={draft.avatar_shape}
                    color={draft.avatar_color}
                    size="xl"
                  />
                  <input
                    ref={avatarInput}
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    className="hidden"
                    onChange={handleSelectAvatar}
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={locked || busy}
                      onClick={() => avatarInput.current?.click()}
                    >
                      <Upload className="size-3.5" />
                      {pendingAvatarPreview || presetAvatarUrl
                        ? '更换头像'
                        : '上传头像'}
                    </Button>
                    {(pendingAvatarPreview || presetAvatarUrl) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={locked || busy}
                        onClick={clearPendingAvatar}
                      >
                        <X className="size-3.5" />
                        移除图片
                      </Button>
                    )}
                  </div>
                </div>
                <label className="block">
                  <span className="sr-only">Dot 名称</span>
                  <Input
                    ref={nameInput}
                    value={draft.name}
                    maxLength={80}
                    disabled={locked || busy}
                    onChange={(event) => field({ name: event.target.value })}
                    placeholder="给您的 Dot 起个名字"
                    className="min-h-11 text-center text-base"
                  />
                </label>
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    已完整初始化的角色模板（点选即自动配齐身份、风格、工作流与工具规范）
                  </p>
                  <div
                    role="group"
                    data-guide-anchor="quick-dot-presets"
                    aria-label="快速角色预设"
                    className="grid grid-cols-2 gap-2"
                  >
                    {DOT_ROLE_PRESETS.map((preset) => {
                      const active =
                        draft.name === preset.name &&
                        draft.avatar_shape === preset.avatar_shape &&
                        draft.avatar_color === preset.avatar_color;
                      const alreadyCreated = existingProfileNames.has(
                        preset.name,
                      );
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          aria-pressed={active}
                          disabled={locked || busy}
                          onClick={() =>
                            field({
                              name: preset.name,
                              avatar_shape: preset.avatar_shape,
                              avatar_color: preset.avatar_color,
                              identity_prompt: preset.identity_prompt,
                              soul_prompt: preset.soul_prompt,
                              agents_prompt: preset.agents_prompt,
                              tools_prompt: preset.tools_prompt,
                              reasoning_effort: preset.reasoning_effort,
                            })
                          }
                          className="flex min-h-11 min-w-11 items-center gap-2.5 rounded-lg border border-border bg-surface/60 px-2.5 py-2 text-left transition-colors hover:bg-surface-hover aria-pressed:border-primary aria-pressed:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 cursor-pointer"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <span className="truncate">{preset.name}</span>
                              {alreadyCreated && (
                                <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-normal text-muted-foreground">
                                  已有
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {preset.summary}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div
                  className="space-y-2"
                  data-guide-anchor="quick-dot-avatar-picker"
                  data-avatar-selected={
                    pendingAvatarPreview || presetAvatarUrl ? 'true' : 'false'
                  }
                >
                  <p className="text-xs text-muted-foreground">
                    选一个头像，也可以上传自己的图片
                  </p>
                  <PresetAvatarPicker
                    selected={presetAvatarUrl}
                    disabled={locked || busy}
                    onSelect={handleSelectPreset}
                  />
                </div>
                <details>
                  <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground">
                    {draft.identity_prompt.trim() ||
                    draft.soul_prompt.trim() ||
                    draft.agents_prompt.trim() ||
                    draft.tools_prompt.trim()
                      ? '查看/微调完整角色设定（已初始化身份·风格·工作流·工具）'
                      : '补充角色说明（可选）'}
                  </summary>
                  <div className="space-y-3 pt-1">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        身份定位
                      </span>
                      <textarea
                        value={draft.identity_prompt}
                        disabled={locked || busy}
                        maxLength={4000}
                        onChange={(event) =>
                          field({ identity_prompt: event.target.value })
                        }
                        className="min-h-20 w-full rounded-lg border bg-background p-2.5 text-sm"
                        placeholder="例如：负责资料调研、方案对比与事实核验"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        沟通风格与边界
                      </span>
                      <textarea
                        value={draft.soul_prompt}
                        disabled={locked || busy}
                        maxLength={4000}
                        onChange={(event) =>
                          field({ soul_prompt: event.target.value })
                        }
                        className="min-h-16 w-full rounded-lg border bg-background p-2.5 text-sm"
                        placeholder="例如：客观克制、重证据，不把猜测当结论"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        工作方式与输出规范
                      </span>
                      <textarea
                        value={draft.agents_prompt}
                        disabled={locked || busy}
                        maxLength={4000}
                        onChange={(event) =>
                          field({ agents_prompt: event.target.value })
                        }
                        className="min-h-16 w-full rounded-lg border bg-background p-2.5 text-sm"
                        placeholder="例如：先给结论，再列 2–3 个方案对比与风险点"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        工具与核验原则
                      </span>
                      <textarea
                        value={draft.tools_prompt}
                        disabled={locked || busy}
                        maxLength={4000}
                        onChange={(event) =>
                          field({ tools_prompt: event.target.value })
                        }
                        className="min-h-16 w-full rounded-lg border bg-background p-2.5 text-sm"
                        placeholder="例如：先读工作区事实再判断，改动后跑测试验证"
                      />
                    </label>
                  </div>
                </details>
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
              </form>
              <div className="flex justify-end gap-3 border-t bg-background px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={busy}
                  onClick={browse}
                >
                  取消
                </Button>
                <Button
                  form="quick-dot-form"
                  type="submit"
                  data-guide-anchor="quick-dot-create-button"
                  className="min-h-11"
                  disabled={busy || !draft.name.trim()}
                >
                  {busy && <Loader2 className="size-4 animate-spin" />}
                  {busy
                    ? '正在创建…'
                    : locked
                      ? '重试并开始对话'
                      : '创建并开始对话'}
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </CreationContext.Provider>
  );
}

export function ConversationNavigationTrigger() {
  const navigation = useQuickBot();
  if (!navigation) return null;
  return (
    <button
      type="button"
      aria-label="Dot 和对话"
      aria-haspopup="dialog"
      onClick={navigation.browse}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <PanelLeft className="size-5" />
    </button>
  );
}
