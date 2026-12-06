import { create } from 'zustand';

export type GuidedMissionId = 'personal-loop' | 'team-collab';

export interface GuidedStepDef {
  id: string;
  shortTitle: string;
  title: string;
  instruction: string;
  samplePrompt?: string;
  altSampleLabel?: string;
  altSamplePrompt?: string;
  composerTarget?: 'chat' | 'group';
}

export interface GuidedMissionDef {
  id: GuidedMissionId;
  badge: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  steps: readonly GuidedStepDef[];
}

export const GUIDED_MISSIONS: Record<GuidedMissionId, GuidedMissionDef> = {
  'personal-loop': {
    id: 'personal-loop',
    badge: '单 Dot 体验',
    title: '记忆驱动决策 + 持续跟进',
    subtitle:
      '跟着位置弹窗一步步实操：写入规则 → 去记忆页验真 → 冲突决策与改条件 → 看记忆版本变化 → 核验落盘文件与跟进任务 → F5 刷新验证。',
    durationLabel: '约 3 分钟',
    steps: [
      {
        id: 'remember-send',
        shortTitle: '写入规则',
        title: '教米饭记住你的日程规则',
        instruction:
          '点「填入示例」或自己改时间后发出去，米饭会真实把规则写入工作区长期记忆。',
        samplePrompt:
          '你好米饭，我是小范。请记住我的日程规则：周四 14:00-15:00 是固定组会；重要面试或汇报前至少留 60 分钟准备，任何对外确认发送前都必须先让我过目。',
        composerTarget: 'chat',
      },
      {
        id: 'inspect-memory-v1',
        shortTitle: '查看记忆',
        title: '去「记忆」页亲眼看刚写入的规则',
        instruction:
          '规则已真实落库！按高亮提示打开左侧「高级功能 → 记忆」，查看刚生成的记忆条目与版本号。',
      },
      {
        id: 'conflict-send',
        shortTitle: '冲突决策',
        title: '抛出改期冲突，看记忆如何决策',
        instruction:
          '把一个带时间冲突的改期请求发出去（时间可随意改），观察它是否自动引用刚才的组会与 60 分钟缓冲给出建议和草稿。',
        samplePrompt:
          '对方把周四的技术面试改期了，给了 14:30 和 15:30 两个候选时间，帮我判断选哪个并起草回复，发送前先给我确认。',
        composerTarget: 'chat',
      },
      {
        id: 'mutate-send',
        shortTitle: '改条件/控范围',
        title: '亲手改条件，或验证“仅本次例外”',
        instruction:
          '试试「改试 16:00」看结论直接反转，或发送「仅本次接受 15:30，别改 60 分钟长期规则」验证例外作用域。',
        samplePrompt:
          '我仅本次接受周四 15:30，但不要修改我“面试前留 60 分钟准备”的长期规则，请帮我更新一版可直接发给对方的回复草稿。',
        altSampleLabel: '改试 16:00',
        altSamplePrompt:
          '对方改口说周四 16:00 也可以，按我之前的组会和 60 分钟准备规则重新判断，并更新回复草稿。',
        composerTarget: 'chat',
      },
      {
        id: 'inspect-memory-scope',
        shortTitle: '核对记忆变化',
        title: '再去「记忆」页核对长期规则有没有被污染',
        instruction:
          '点击高亮处进入「记忆」页对比：选“仅本次接受”时原规则应保持不变；若要求修改习惯，这里会看到新版本。',
      },
      {
        id: 'delegate-send',
        shortTitle: '落盘与跟进',
        title: '把安排写入文件并建跟进任务',
        instruction:
          '让米饭把确认事项写入工作区文件 interview-followup.md，并创建一个真实跟进任务。',
        samplePrompt:
          '请把周四面试的确认安排和待核对事项写入工作区文件 interview-followup.md，并创建一个明天提醒我检查对方是否最终确认的跟进任务。',
        composerTarget: 'chat',
      },
      {
        id: 'inspect-files',
        shortTitle: '核验项目文件',
        title: '打开右侧「项目文件」看真实落盘结果',
        instruction:
          '点右上角高亮按钮展开上下文面板，在「项目文件」里直接点开刚生成的 interview-followup.md 核验内容。',
      },
      {
        id: 'inspect-work-and-reload',
        shortTitle: '任务与 F5 验真',
        title: '查看跟进任务并按 F5 刷新验真',
        instruction:
          '点左侧高亮的「我的工作」→「计划与例行」看到真实持久化的任务，再按一次 F5 刷新验证状态完全不丢。',
      },
    ],
  },
  'team-collab': {
    id: 'team-collab',
    badge: '多 Dot 协同',
    title: '组建 3 人 AI 评审小组',
    subtitle:
      '独立的多 Dot 协同场景：选建完整初始化的角色 Dot → 拉团队群聊 → 用 @ 触发正反分工评审 → 加硬约束收敛拍板。',
    durationLabel: '约 3 分钟',
    steps: [
      {
        id: 'recruit-dots',
        shortTitle: '选建 Dot',
        title: '创建 2 个专职 Dot（模板已配齐）',
        instruction:
          '点左侧高亮的「+」打开新建面板，直接点选已完整初始化的「研究员」和「挑刺审稿人」创建即可。',
      },
      {
        id: 'create-group',
        shortTitle: '新建群聊',
        title: '拉一个 3 人团队群聊',
        instruction:
          '点左侧「团队群聊」旁的高亮「+」，把米饭和你刚创建的 2 个专职 Dot 拉进同一个群。',
      },
      {
        id: 'mention-review',
        shortTitle: '@ 分工评审',
        title: '抛出真题，用 @ 让不同角色分工评审',
        instruction:
          '点「填入示例」或改成你的真实问题发到群里，观察「研究员」出方案、「挑刺审稿人」找边界漏洞。',
        composerTarget: 'group',
      },
      {
        id: 'add-constraint',
        shortTitle: '加约束拍板',
        title: '追加硬约束，让主协调收敛定稿',
        instruction:
          '补一条现实约束（如只有 3 天工期）并 @ 主协调 Dot，看它结合大家指出的坑收敛出最小可行方案。',
        composerTarget: 'group',
      },
    ],
  },
};

const STORAGE_KEY = 'fandot.guided_mission.v2';
const BOOT_TOKEN = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export interface PendingComposerPrefill {
  id: number;
  target: 'chat' | 'group';
  text: string;
}

interface PersistedMissionState {
  activeMissionId: GuidedMissionId | null;
  stepIndex: number;
  minimized: boolean;
  completedMissions: GuidedMissionId[];
  reloadArmedBootToken: string | null;
  reloadVerified: boolean;
  lastChatUrl: string | null;
}

function loadPersisted(): PersistedMissionState {
  const fallback: PersistedMissionState = {
    activeMissionId: null,
    stepIndex: 0,
    minimized: false,
    completedMissions: [],
    reloadArmedBootToken: null,
    reloadVerified: false,
    lastChatUrl: null,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedMissionState>;
    const activeMissionId =
      parsed.activeMissionId === 'personal-loop' ||
      parsed.activeMissionId === 'team-collab'
        ? parsed.activeMissionId
        : null;
    const maxStep = activeMissionId
      ? GUIDED_MISSIONS[activeMissionId].steps.length - 1
      : 0;
    const stepIndex =
      typeof parsed.stepIndex === 'number'
        ? Math.max(0, Math.min(maxStep, Math.floor(parsed.stepIndex)))
        : 0;
    const completedMissions = Array.isArray(parsed.completedMissions)
      ? parsed.completedMissions.filter(
          (id): id is GuidedMissionId =>
            id === 'personal-loop' || id === 'team-collab',
        )
      : [];
    const reloadArmedBootToken =
      typeof parsed.reloadArmedBootToken === 'string'
        ? parsed.reloadArmedBootToken
        : null;
    const lastStepIdx = GUIDED_MISSIONS['personal-loop'].steps.length - 1;
    const reloadVerified =
      parsed.reloadVerified === true ||
      (activeMissionId === 'personal-loop' &&
        stepIndex === lastStepIdx &&
        reloadArmedBootToken !== null &&
        reloadArmedBootToken !== BOOT_TOKEN);
    return {
      activeMissionId,
      stepIndex,
      minimized: parsed.minimized === true,
      completedMissions,
      reloadArmedBootToken,
      reloadVerified,
      lastChatUrl:
        typeof parsed.lastChatUrl === 'string' ? parsed.lastChatUrl : null,
    };
  } catch {
    return fallback;
  }
}

function savePersisted(state: PersistedMissionState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Storage may be unavailable */
  }
}

interface GuidedMissionStore extends PersistedMissionState {
  pendingPrefill: PendingComposerPrefill | null;
  startMission: (id: GuidedMissionId) => void;
  setStepIndex: (index: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  toggleMinimized: () => void;
  finishMission: () => void;
  dismissMission: () => void;
  armReloadCheck: () => void;
  setLastChatUrl: (url: string) => void;
  queuePrefill: (target: 'chat' | 'group', text: string) => void;
  consumePrefill: (target: 'chat' | 'group') => PendingComposerPrefill | null;
}

const initial = loadPersisted();
let prefillCounter = 0;

function persistSnapshot(state: GuidedMissionStore): void {
  savePersisted({
    activeMissionId: state.activeMissionId,
    stepIndex: state.stepIndex,
    minimized: state.minimized,
    completedMissions: state.completedMissions,
    reloadArmedBootToken: state.reloadArmedBootToken,
    reloadVerified: state.reloadVerified,
    lastChatUrl: state.lastChatUrl,
  });
}

export const useGuidedMissionStore = create<GuidedMissionStore>((set, get) => ({
  ...initial,
  pendingPrefill: null,

  startMission: (id) => {
    set({
      activeMissionId: id,
      stepIndex: 0,
      minimized: false,
      reloadArmedBootToken: null,
      reloadVerified: false,
    });
    persistSnapshot(get());
  },

  setStepIndex: (index) => {
    const { activeMissionId } = get();
    if (!activeMissionId) return;
    const maxStep = GUIDED_MISSIONS[activeMissionId].steps.length - 1;
    const clamped = Math.max(0, Math.min(maxStep, index));
    set({
      stepIndex: clamped,
      reloadArmedBootToken:
        activeMissionId === 'personal-loop' && clamped === maxStep
          ? BOOT_TOKEN
          : get().reloadArmedBootToken,
    });
    persistSnapshot(get());
  },

  nextStep: () => {
    const { activeMissionId, stepIndex } = get();
    if (!activeMissionId) return;
    const steps = GUIDED_MISSIONS[activeMissionId].steps;
    if (stepIndex >= steps.length - 1) {
      get().finishMission();
      return;
    }
    const next = stepIndex + 1;
    set({
      stepIndex: next,
      reloadArmedBootToken:
        activeMissionId === 'personal-loop' && next === steps.length - 1
          ? BOOT_TOKEN
          : get().reloadArmedBootToken,
    });
    persistSnapshot(get());
  },

  prevStep: () => {
    const { activeMissionId, stepIndex } = get();
    if (!activeMissionId || stepIndex <= 0) return;
    set({ stepIndex: stepIndex - 1 });
    persistSnapshot(get());
  },

  toggleMinimized: () => {
    set((s) => ({ minimized: !s.minimized }));
    persistSnapshot(get());
  },

  finishMission: () => {
    const { activeMissionId, completedMissions } = get();
    const nextCompleted =
      activeMissionId && !completedMissions.includes(activeMissionId)
        ? [...completedMissions, activeMissionId]
        : completedMissions;
    set({
      activeMissionId: null,
      stepIndex: 0,
      minimized: false,
      completedMissions: nextCompleted,
      reloadArmedBootToken: null,
      reloadVerified: false,
    });
    persistSnapshot(get());
  },

  dismissMission: () => {
    set({
      activeMissionId: null,
      stepIndex: 0,
      minimized: false,
      reloadArmedBootToken: null,
      reloadVerified: false,
    });
    persistSnapshot(get());
  },

  armReloadCheck: () => {
    if (get().reloadArmedBootToken === BOOT_TOKEN) return;
    set({ reloadArmedBootToken: BOOT_TOKEN });
    persistSnapshot(get());
  },

  setLastChatUrl: (url) => {
    if (get().lastChatUrl === url) return;
    set({ lastChatUrl: url });
    persistSnapshot(get());
  },

  queuePrefill: (target, text) => {
    prefillCounter += 1;
    set({ pendingPrefill: { id: prefillCounter, target, text } });
  },

  consumePrefill: (target) => {
    const pending = get().pendingPrefill;
    if (!pending || pending.target !== target) return null;
    set({ pendingPrefill: null });
    return pending;
  },
}));
