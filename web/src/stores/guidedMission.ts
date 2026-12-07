import { create } from 'zustand';
import type { GoalStatus } from './goals';

export type GuidedMissionId =
  | 'personal-loop'
  | 'team-collab'
  | 'long-term-goal';

export interface GuidedGoalDraft {
  title: string;
  objective: string;
  criteria: string;
  next_action: string;
  budget: number;
}

export const LONG_TERM_GOAL_SAMPLE_DRAFT: GuidedGoalDraft = {
  title: '7 天攻克 TypeScript 工程实战',
  objective:
    '在 7 天内系统掌握「TypeScript 工程实战」（可替换为任意本周想攻克的技能），按天推进每日学习与练习，每轮通过成果卡片提交精炼的当日计划与复盘供我核验，并根据每天的完成情况与卡点动态调整次日安排。',
  criteria: [
    '每天提交一份精炼可执行的阶段成果卡片（含当日学习重点、1 个 30-60 分钟练习与自测清单），供我审核批准',
    '每天对照前一日进展与卡点复盘，未完成或薄弱项并入次日计划并重新平衡时长',
    '第 7 天汇总本周薄弱点速查表与最终复盘成果，经我核对确认后完成目标',
  ].join('\n'),
  next_action:
    '先列出 7 天主题简表，并直接提交 Day 1 成果卡片（以 `# Day 1：...` 开头，包含学习重点、1 个实战练习与自测清单）供我审阅',
  budget: 7,
};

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
          '点下方「填入示例」（或自己改时间），再点击输入框右下角的发送按钮（↑），米饭会调用大模型把规则真实写入工作区长期记忆。',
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
          '点「填入示例」并发送，米饭会把确认事项真实写入当前工作区根目录的 interview-followup.md（稍后在会话最右上角「展开上下文面板 → 项目文件」里可直接查看），同时创建一个真实跟进任务。',
        samplePrompt:
          '请把周四面试的确认安排和待核对事项写入工作区文件 interview-followup.md，并创建一个明天提醒我检查对方是否最终确认的跟进任务。',
        composerTarget: 'chat',
      },
      {
        id: 'inspect-files',
        shortTitle: '核验项目文件',
        title: '打开右上角「项目文件」看 interview-followup.md',
        instruction:
          '点击会话最右上角高亮的「展开上下文面板」图标，在右侧弹出的「项目文件」列表中即可看到并点开刚生成的 interview-followup.md。',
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
  'long-term-goal': {
    id: 'long-term-goal',
    badge: '长目标委托',
    title: '7 天攻克一项技能：每日推进与动态纠偏',
    subtitle:
      '签下 7 天每日推进契约（预算 7 轮）→ 自动跑 Day 1 并审批成果 → 反馈卡点 → 推进 Day 2 验跨天纠偏 → 暂停/继续与 F5 常驻验真。',
    durationLabel: '约 4 分钟',
    steps: [
      {
        id: 'open-work',
        shortTitle: '进入工作台',
        title: '打开「我的工作」长目标工作台',
        instruction:
          '普通聊天适合一问一答；跨多天推进、需要每日打卡与预算上限的目标，点左侧高亮的「我的工作」签成长期委托。',
      },
      {
        id: 'create-goal',
        shortTitle: '签 7 天契约',
        title: '新建一个 7 天每日推进目标',
        instruction:
          '点「填入 7 天示例」会自动打开抽屉并填好目标、每日完成条件与 7 轮预算（主题可改成你本周真想学的），核对后点「创建委托」。',
      },
      {
        id: 'approve-day1',
        shortTitle: '批准 Day 1',
        title: '进入专属会话，批准 Day 1 阶段成果',
        instruction:
          '创建后已自动启动 Day 1（1/7 轮）！先进入专属会话等待 Day 1 成果卡片出现，核对内容后点击「批准此产物」完成本轮审批。',
      },
      {
        id: 'feedback-day1',
        shortTitle: '反馈卡点',
        title: '发送 Day 1 卡点反馈，给 Day 2 接力',
        instruction:
          'Day 1 成果已批准！点「填入 Day 1 反馈示例」（或写下你自己的真实卡点），再点击右下角发送按钮（↑）发出，让米饭结合卡点重排 Day 2。',
        samplePrompt:
          'Day 1 我完成了 70%，基础类型没问题，但在泛型约束和类型推断这块卡住了；明天 Day 2 工作较忙只有 40 分钟，请结合这个卡点重排 Day 2 的学习与练习。',
        composerTarget: 'chat',
      },
      {
        id: 'advance-day2',
        shortTitle: '推进 Day 2',
        title: '回「我的工作」点「继续」推进 Day 2',
        instruction:
          'Day 1 成果已审批留档，目标停在等待你决定下一步。点高亮的「继续」（或「开始执行」）发起 Day 2（2/7 轮），Dot 会在同一专属会话里接住前一日成果与卡点动态重排。',
      },
      {
        id: 'control-and-reload',
        shortTitle: '控节奏与验真',
        title: '体验暂停 / 继续，并按 F5 刷新验证常驻',
        instruction:
          '长目标随时可控：试试点一下「暂停」再点「继续」，再按一次 F5 刷新页面，验证 7 天目标、2/7 预算与执行记录完全不丢。',
      },
      {
        id: 'wrap-up',
        shortTitle: '长留或签收',
        title: '留着本周真用，或「核对并完成」体验收尾',
        instruction:
          '这个 7 天目标可以直接留在「我的工作」里接下来几天按天真推；如果只是试用，也可以点「核对并完成」体验签收闭环，并在底部将成果转存长期记忆。',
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

export interface PendingGoalPrefill {
  id: number;
  draft: GuidedGoalDraft;
}

function isValidMissionId(value: unknown): value is GuidedMissionId {
  return (
    value === 'personal-loop' ||
    value === 'team-collab' ||
    value === 'long-term-goal'
  );
}

function isReloadStep(
  missionId: GuidedMissionId | null,
  stepIndex: number,
): boolean {
  if (!missionId) return false;
  const step = GUIDED_MISSIONS[missionId].steps[stepIndex];
  return (
    (missionId === 'personal-loop' && step?.id === 'inspect-work-and-reload') ||
    (missionId === 'long-term-goal' && step?.id === 'control-and-reload')
  );
}

interface PersistedMissionState {
  activeMissionId: GuidedMissionId | null;
  stepIndex: number;
  minimized: boolean;
  completedMissions: GuidedMissionId[];
  reloadArmedBootToken: string | null;
  reloadVerified: boolean;
  lastChatUrl: string | null;
  guidedGoalId: string | null;
  guidedGoalSessionId: string | null;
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
    guidedGoalId: null,
    guidedGoalSessionId: null,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedMissionState>;
    const activeMissionId = isValidMissionId(parsed.activeMissionId)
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
      ? parsed.completedMissions.filter(isValidMissionId)
      : [];
    const reloadArmedBootToken =
      typeof parsed.reloadArmedBootToken === 'string'
        ? parsed.reloadArmedBootToken
        : null;
    const reloadVerified =
      parsed.reloadVerified === true ||
      (isReloadStep(activeMissionId, stepIndex) &&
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
      guidedGoalId:
        typeof parsed.guidedGoalId === 'string' ? parsed.guidedGoalId : null,
      guidedGoalSessionId:
        typeof parsed.guidedGoalSessionId === 'string'
          ? parsed.guidedGoalSessionId
          : null,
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
  pendingGoalPrefill: PendingGoalPrefill | null;
  guidedGoalStatus: GoalStatus | null;
  guidedGoalHasActiveRun: boolean;
  lastStepActionDone: boolean;
  startMission: (id: GuidedMissionId) => void;
  setStepIndex: (index: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  toggleMinimized: () => void;
  finishMission: () => void;
  dismissMission: () => void;
  armReloadCheck: () => void;
  setLastChatUrl: (url: string) => void;
  setGuidedGoalId: (goalId: string | null) => void;
  syncGuidedGoalState: (
    goalId: string,
    status: GoalStatus,
    hasActiveRun: boolean,
    sessionId?: string | null,
  ) => void;
  notifyGoalEvent: (
    event: 'created' | 'approved' | 'executed' | 'completed',
    goalId?: string,
    sessionId?: string | null,
  ) => void;
  notifyComposerSent: (target: 'chat' | 'group') => void;
  queuePrefill: (target: 'chat' | 'group', text: string) => void;
  consumePrefill: (target: 'chat' | 'group') => PendingComposerPrefill | null;
  queueGoalPrefill: (draft: GuidedGoalDraft) => void;
  consumeGoalPrefill: () => PendingGoalPrefill | null;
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
    guidedGoalId: state.guidedGoalId,
    guidedGoalSessionId: state.guidedGoalSessionId,
  });
}

export const useGuidedMissionStore = create<GuidedMissionStore>((set, get) => ({
  ...initial,
  pendingPrefill: null,
  pendingGoalPrefill: null,
  guidedGoalStatus: null,
  guidedGoalHasActiveRun: false,
  lastStepActionDone: false,

  startMission: (id) => {
    set({
      activeMissionId: id,
      stepIndex: 0,
      minimized: false,
      reloadArmedBootToken: null,
      reloadVerified: false,
      guidedGoalId: null,
      guidedGoalSessionId: null,
      guidedGoalStatus: null,
      guidedGoalHasActiveRun: false,
      lastStepActionDone: false,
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
      lastStepActionDone: false,
      reloadArmedBootToken: isReloadStep(activeMissionId, clamped)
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
      lastStepActionDone: false,
      reloadArmedBootToken: isReloadStep(activeMissionId, next)
        ? BOOT_TOKEN
        : get().reloadArmedBootToken,
    });
    persistSnapshot(get());
  },

  prevStep: () => {
    const { activeMissionId, stepIndex } = get();
    if (!activeMissionId || stepIndex <= 0) return;
    set({ stepIndex: stepIndex - 1, lastStepActionDone: false });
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
      guidedGoalId: null,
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
      guidedGoalId: null,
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

  setGuidedGoalId: (goalId) => {
    if (get().guidedGoalId === goalId) return;
    set({ guidedGoalId: goalId });
    persistSnapshot(get());
  },

  syncGuidedGoalState: (goalId, status, hasActiveRun, sessionId) => {
    const state = get();
    if (state.activeMissionId !== 'long-term-goal') return;
    if (state.guidedGoalId && state.guidedGoalId !== goalId) return;
    const nextSessionId = sessionId ?? state.guidedGoalSessionId;
    if (
      state.guidedGoalStatus === status &&
      state.guidedGoalHasActiveRun === hasActiveRun &&
      state.guidedGoalSessionId === nextSessionId
    ) {
      return;
    }
    set({
      guidedGoalId: state.guidedGoalId ?? goalId,
      guidedGoalSessionId: nextSessionId,
      guidedGoalStatus: status,
      guidedGoalHasActiveRun: hasActiveRun,
    });
    if (nextSessionId !== state.guidedGoalSessionId) {
      persistSnapshot(get());
    }
  },

  notifyGoalEvent: (event, goalId, sessionId) => {
    const { activeMissionId, stepIndex } = get();
    if (activeMissionId !== 'long-term-goal') return;
    const step = GUIDED_MISSIONS['long-term-goal'].steps[stepIndex];
    if (event === 'created') {
      if (goalId || sessionId) {
        set({
          ...(goalId ? { guidedGoalId: goalId } : {}),
          ...(sessionId ? { guidedGoalSessionId: sessionId } : {}),
        });
      }
      if (step?.id === 'open-work' || step?.id === 'create-goal') {
        get().setStepIndex(2);
      } else {
        persistSnapshot(get());
      }
      return;
    }
    if (event === 'approved' && step?.id === 'approve-day1') {
      get().setStepIndex(3);
      return;
    }
    if (event === 'executed' && step?.id === 'advance-day2') {
      if (goalId) set({ guidedGoalId: goalId });
      get().setStepIndex(5);
      return;
    }
    if (event === 'completed' && step?.id === 'wrap-up') {
      get().finishMission();
    }
  },

  notifyComposerSent: (target) => {
    const { activeMissionId, stepIndex } = get();
    if (!activeMissionId) return;
    const steps = GUIDED_MISSIONS[activeMissionId].steps;
    const step = steps[stepIndex];
    if (!step || step.composerTarget !== target) return;
    if (stepIndex < steps.length - 1) {
      get().setStepIndex(stepIndex + 1);
    } else {
      set({ lastStepActionDone: true });
    }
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

  queueGoalPrefill: (draft) => {
    prefillCounter += 1;
    set({ pendingGoalPrefill: { id: prefillCounter, draft } });
  },

  consumeGoalPrefill: () => {
    const pending = get().pendingGoalPrefill;
    if (!pending) return null;
    set({ pendingGoalPrefill: null });
    return pending;
  },
}));
