import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardEdit,
  Compass,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  GUIDED_MISSIONS,
  LONG_TERM_GOAL_SAMPLE_DRAFT,
  useGuidedMissionStore,
} from '../../stores/guidedMission';
import { useAgentProfilesStore } from '../../stores/agent-profiles';
import { useChatStore } from '../../stores/chat';
import { useQuickBot } from '../agents/QuickBotDialog';
import { getAgentProfileDisplayName } from '../../utils/agent-product';
import { isAdvancedRoutePath } from '../layout/AdvancedLayout';

type Placement = 'top' | 'bottom' | 'left' | 'right';

interface AnchorTarget {
  selectors: string[];
  placement: Placement;
  title: string;
  body: string;
  highlightHint?: string;
}

interface PositionedBox {
  x: number;
  y: number;
  width: number;
  placement: Placement;
  arrowOffset: number;
  targetRect: DOMRect | null;
  matchedSelector: string | null;
}

function findVisibleTarget(
  selectors: string[],
): { element: HTMLElement; rect: DOMRect; selector: string } | null {
  for (const selector of selectors) {
    const candidates = document.querySelectorAll<HTMLElement>(selector);
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return { element: el, rect, selector };
      }
    }
  }
  return null;
}

function computePosition(
  rect: DOMRect | null,
  preferred: Placement,
  popW: number,
  popH: number,
): PositionedBox {
  const margin = 12;
  const gap = 14;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(popW, vw - margin * 2);

  if (!rect) {
    return {
      x: Math.max(margin, vw - width - 20),
      y: Math.max(margin, vh - popH - 24),
      width,
      placement: 'top',
      arrowOffset: width / 2,
      targetRect: null,
      matchedSelector: null,
    };
  }

  const fits: Record<Placement, boolean> = {
    right: rect.right + gap + width <= vw - margin,
    left: rect.left - gap - width >= margin,
    top: rect.top - gap - popH >= margin,
    bottom: rect.bottom + gap + popH <= vh - margin,
  };

  const orderByPreferred: Record<Placement, Placement[]> = {
    right: ['right', 'left', 'bottom', 'top'],
    left: ['left', 'right', 'bottom', 'top'],
    top: ['top', 'bottom', 'right', 'left'],
    bottom: ['bottom', 'top', 'right', 'left'],
  };

  const placement =
    orderByPreferred[preferred].find((side) => fits[side]) ?? preferred;

  let x = 0;
  let y = 0;
  if (placement === 'right') {
    x = rect.right + gap;
    y = rect.top + rect.height / 2 - popH / 2;
  } else if (placement === 'left') {
    x = rect.left - gap - width;
    y = rect.top + rect.height / 2 - popH / 2;
  } else if (placement === 'top') {
    x = rect.left + rect.width / 2 - width / 2;
    y = rect.top - gap - popH;
  } else {
    x = rect.left + rect.width / 2 - width / 2;
    y = rect.bottom + gap;
  }

  x = Math.max(margin, Math.min(vw - width - margin, x));
  y = Math.max(margin, Math.min(vh - popH - margin, y));

  const arrowOffset =
    placement === 'top' || placement === 'bottom'
      ? Math.max(20, Math.min(width - 20, rect.left + rect.width / 2 - x))
      : Math.max(20, Math.min(popH - 20, rect.top + rect.height / 2 - y));

  return {
    x,
    y,
    width,
    placement,
    arrowOffset,
    targetRect: rect,
    matchedSelector: null,
  };
}

export function GuidedCoachmark() {
  const location = useLocation();
  const navigate = useNavigate();
  const quickBot = useQuickBot();

  const activeMissionId = useGuidedMissionStore((s) => s.activeMissionId);
  const stepIndex = useGuidedMissionStore((s) => s.stepIndex);
  const minimized = useGuidedMissionStore((s) => s.minimized);
  const reloadVerified = useGuidedMissionStore((s) => s.reloadVerified);
  const lastChatUrl = useGuidedMissionStore((s) => s.lastChatUrl);
  const guidedGoalId = useGuidedMissionStore((s) => s.guidedGoalId);
  const guidedGoalSessionId = useGuidedMissionStore(
    (s) => s.guidedGoalSessionId,
  );
  const guidedGoalStatus = useGuidedMissionStore((s) => s.guidedGoalStatus);
  const guidedGoalHasActiveRun = useGuidedMissionStore(
    (s) => s.guidedGoalHasActiveRun,
  );
  const lastStepActionDone = useGuidedMissionStore((s) => s.lastStepActionDone);
  const setStepIndex = useGuidedMissionStore((s) => s.setStepIndex);
  const nextStep = useGuidedMissionStore((s) => s.nextStep);
  const prevStep = useGuidedMissionStore((s) => s.prevStep);
  const toggleMinimized = useGuidedMissionStore((s) => s.toggleMinimized);
  const finishMission = useGuidedMissionStore((s) => s.finishMission);
  const dismissMission = useGuidedMissionStore((s) => s.dismissMission);
  const armReloadCheck = useGuidedMissionStore((s) => s.armReloadCheck);
  const setLastChatUrl = useGuidedMissionStore((s) => s.setLastChatUrl);
  const queuePrefill = useGuidedMissionStore((s) => s.queuePrefill);
  const queueGoalPrefill = useGuidedMissionStore((s) => s.queueGoalPrefill);

  const profiles = useAgentProfilesStore((s) => s.profiles);
  const activeGroupJid = useChatStore((s) => s.currentGroup);
  const chatGroups = useChatStore((s) => s.groups);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledTargetRef = useRef<HTMLElement | null>(null);
  const scrollSettleTimersRef = useRef<number[]>([]);
  const [box, setBox] = useState<PositionedBox | null>(null);
  const [matchedSelector, setMatchedSelector] = useState<string | null>(null);
  const [modalDialogOpen, setModalDialogOpen] = useState(false);
  const [visitedMemoryThisStep, setVisitedMemoryThisStep] = useState(false);
  const [visitedGoalSessionThisStep, setVisitedGoalSessionThisStep] =
    useState(false);
  const [prefilledStepKey, setPrefilledStepKey] = useState<string | null>(null);
  const [memoryConflictState, setMemoryConflictState] = useState<{
    count: number;
    tabActive: boolean;
  }>({ count: 0, tabActive: false });
  const [mutualReplyEnabled, setMutualReplyEnabled] = useState(false);
  const [quickDotState, setQuickDotState] = useState({
    open: false,
    preset: false,
    avatar: false,
  });

  const mission = activeMissionId ? GUIDED_MISSIONS[activeMissionId] : null;
  const step = mission ? mission.steps[stepIndex] : null;

  const isChatPage = location.pathname.startsWith('/chat/');
  const isMemoryPage = location.pathname.startsWith('/memory');
  const isGoalsPage = location.pathname.startsWith('/goals');
  const isTasksPage = location.pathname.startsWith('/tasks');
  const isBotGroupsIndex = location.pathname === '/bot-groups';
  const isGroupThread = /^\/bot-groups\/.+/.test(location.pathname);
  const currentAgentParam = new URLSearchParams(location.search).get('agent');
  const isGuidedGoalSession =
    isChatPage &&
    Boolean(currentAgentParam) &&
    (!guidedGoalSessionId || currentAgentParam === guidedGoalSessionId);

  // Remember latest chat URL so returning from /memory or /tasks lands on the exact conversation
  useEffect(() => {
    if (isChatPage) {
      setLastChatUrl(location.pathname + location.search);
    }
  }, [isChatPage, location.pathname, location.search, setLastChatUrl]);

  // Reset per-step visit flags when step changes
  useEffect(() => {
    setVisitedMemoryThisStep(false);
    setVisitedGoalSessionThisStep(false);
    setPrefilledStepKey(null);
  }, [activeMissionId, stepIndex]);

  // Mark visited when arriving on /memory during an inspect-memory step
  useEffect(() => {
    if (
      activeMissionId === 'personal-loop' &&
      (step?.id === 'inspect-memory-v1' ||
        step?.id === 'inspect-memory-scope') &&
      isMemoryPage
    ) {
      setVisitedMemoryThisStep(true);
    }
  }, [activeMissionId, step?.id, isMemoryPage]);

  // Auto-advance after user returns from /memory back to /chat/...
  useEffect(() => {
    if (
      activeMissionId === 'personal-loop' &&
      visitedMemoryThisStep &&
      isChatPage &&
      (step?.id === 'inspect-memory-v1' || step?.id === 'inspect-memory-scope')
    ) {
      setStepIndex(stepIndex + 1);
    }
  }, [
    activeMissionId,
    visitedMemoryThisStep,
    isChatPage,
    step?.id,
    stepIndex,
    setStepIndex,
  ]);

  // Auto-advance Route A Step 7 (inspect-files) once the user opens the context panel and interacts with project files
  useEffect(() => {
    if (
      activeMissionId !== 'personal-loop' ||
      step?.id !== 'inspect-files' ||
      matchedSelector !== '[data-guide-anchor="context-panel-files"]'
    ) {
      return;
    }
    const panel = document.querySelector<HTMLElement>(
      '[data-guide-anchor="context-panel-files"]',
    );
    if (!panel) return;
    const onInteract = () => {
      setStepIndex(stepIndex + 1);
    };
    panel.addEventListener('click', onInteract, { once: true });
    return () => {
      panel.removeEventListener('click', onInteract);
    };
  }, [activeMissionId, step?.id, matchedSelector, stepIndex, setStepIndex]);

  // Arm F5 reload check on the final Route A step once the user reaches /tasks or /goals
  useEffect(() => {
    if (
      activeMissionId === 'personal-loop' &&
      step?.id === 'inspect-work-and-reload' &&
      (isTasksPage || isGoalsPage)
    ) {
      armReloadCheck();
    }
  }, [activeMissionId, step?.id, isTasksPage, isGoalsPage, armReloadCheck]);

  // Auto-advance Route C Step 1 (open-work) -> Step 2 (create-goal) on /goals
  useEffect(() => {
    if (
      activeMissionId === 'long-term-goal' &&
      step?.id === 'open-work' &&
      isGoalsPage
    ) {
      setStepIndex(1);
    }
  }, [activeMissionId, step?.id, isGoalsPage, setStepIndex]);

  // Track visit into goal's dedicated chat session during Day 1 feedback
  useEffect(() => {
    if (
      activeMissionId === 'long-term-goal' &&
      step?.id === 'feedback-day1' &&
      isGuidedGoalSession
    ) {
      setVisitedGoalSessionThisStep(true);
    }
  }, [activeMissionId, step?.id, isGuidedGoalSession]);

  // Auto-advance Route C Step 4 (feedback-day1) -> Step 5 (advance-day2) after returning to /goals
  useEffect(() => {
    if (
      activeMissionId === 'long-term-goal' &&
      visitedGoalSessionThisStep &&
      step?.id === 'feedback-day1' &&
      isGoalsPage &&
      guidedGoalStatus !== null &&
      guidedGoalStatus !== 'waiting_for_approval' &&
      !guidedGoalHasActiveRun
    ) {
      setStepIndex(4);
    }
  }, [
    activeMissionId,
    visitedGoalSessionThisStep,
    step?.id,
    isGoalsPage,
    guidedGoalStatus,
    guidedGoalHasActiveRun,
    setStepIndex,
  ]);

  // Arm F5 reload check on Route C Step 6 (control-and-reload) on /goals, and auto-advance once F5 verified
  useEffect(() => {
    if (
      activeMissionId === 'long-term-goal' &&
      step?.id === 'control-and-reload' &&
      isGoalsPage
    ) {
      if (reloadVerified) {
        setStepIndex(6);
      } else {
        armReloadCheck();
      }
    }
  }, [
    activeMissionId,
    step?.id,
    isGoalsPage,
    reloadVerified,
    armReloadCheck,
    setStepIndex,
  ]);

  // Resolve user's real Dots for Route B
  const { defaultDotName, specialistDots, hasResearcher, hasReviewer } =
    useMemo(() => {
      const def = profiles.find((p) => p.is_default);
      const nonDefault = profiles.filter((p) => !p.is_default);
      const names = new Set(profiles.map((p) => p.name.trim()));
      return {
        defaultDotName: def ? getAgentProfileDisplayName(def.name) : '米饭',
        specialistDots: nonDefault,
        hasResearcher: names.has('研究员'),
        hasReviewer: names.has('挑刺审稿人'),
      };
    }, [profiles]);

  // Auto-advance Route B Step 1 -> Step 2 once user has >= 2 specialist Dots and dialog is closed
  useEffect(() => {
    if (
      activeMissionId === 'team-collab' &&
      step?.id === 'recruit-dots' &&
      specialistDots.length >= 2 &&
      !quickDotState.open
    ) {
      setStepIndex(1);
    }
  }, [
    activeMissionId,
    step?.id,
    specialistDots.length,
    quickDotState.open,
    setStepIndex,
  ]);

  // Auto-advance Route B Step 2 -> Step 3 once user enters a real group thread
  useEffect(() => {
    if (
      activeMissionId === 'team-collab' &&
      step?.id === 'create-group' &&
      isGroupThread
    ) {
      setStepIndex(2);
    }
  }, [activeMissionId, step?.id, isGroupThread, setStepIndex]);

  const dynamicTeamPrompts = useMemo(() => {
    const researcher =
      specialistDots.find((p) => p.name.trim() === '研究员') ??
      specialistDots[0];
    const reviewer =
      specialistDots.find((p) => p.name.trim() === '挑刺审稿人') ??
      specialistDots.find((p) => p.id !== researcher?.id);
    const firstMention = researcher
      ? `@${getAgentProfileDisplayName(researcher.name)}`
      : '@研究员';
    const secondMention = reviewer
      ? `@${getAgentProfileDisplayName(reviewer.name)}`
      : '@挑刺审稿人';
    return {
      mentionReview: `我想给项目加一个“离线草稿与自动同步”功能。${firstMention} 先帮我列 2 个主流实现方案和各自优缺点；${secondMention} 帮我挑出最容易踩坑的 3 个边界问题。`,
      addConstraint: `现在约束变了：只有 3 天开发时间，且不能引入重型外部同步服务。@${defaultDotName} 结合刚才大家指出的风险，帮我收敛出一版最小可行落地方案。`,
      mutualReply:
        '不用我逐个点名，大家直接按轮互相讨论一下：如果我们要把刚才的离线草稿功能先上灰度版，最该先砍掉哪一半需求、怎么验证留存？请直接互相补充和反驳。',
    };
  }, [specialistDots, defaultDotName]);

  // Compute exact anchor target & contextual copy based on mission, step, route, and open popovers.
  // Only show the coachmark on pages that actually belong to the active mission step;
  // navigating away to unrelated pages hides it cleanly instead of following the user everywhere.
  const anchorTarget: AnchorTarget | null = useMemo(() => {
    if (!mission || !step) return null;

    const isRelevantRoute = (() => {
      if (activeMissionId === 'personal-loop') {
        switch (step.id) {
          case 'remember-send':
          case 'mutate-send':
          case 'inspect-files':
            return isChatPage;
          case 'inspect-memory-v1':
          case 'inspect-memory-scope':
            return (
              isChatPage ||
              isMemoryPage ||
              isAdvancedRoutePath(location.pathname)
            );
          case 'conflict-send':
          case 'delegate-send':
            return isChatPage || isMemoryPage;
          case 'inspect-work-and-reload':
            return isChatPage || isGoalsPage || isTasksPage;
          default:
            return false;
        }
      }
      if (activeMissionId === 'team-collab') {
        switch (step.id) {
          case 'recruit-dots':
          case 'create-group':
            return isChatPage || isBotGroupsIndex || isGroupThread;
          case 'mention-review':
          case 'add-constraint':
          case 'mutual-reply-discuss':
            return isBotGroupsIndex || isGroupThread;
          default:
            return false;
        }
      }
      if (activeMissionId === 'long-term-goal') {
        switch (step.id) {
          case 'open-work':
            return isChatPage || isGoalsPage;
          case 'create-goal':
          case 'control-and-reload':
          case 'wrap-up':
            return isGoalsPage;
          case 'approve-day1':
          case 'feedback-day1':
          case 'advance-day2':
            return isGoalsPage || isGuidedGoalSession;
          default:
            return false;
        }
      }
      return false;
    })();

    if (!isRelevantRoute) return null;

    if (activeMissionId === 'personal-loop') {
      const currentStepKey = `${activeMissionId}:${step.id}`;
      const isPrefilledNow = prefilledStepKey === currentStepKey;
      switch (step.id) {
        case 'remember-send':
        case 'conflict-send':
        case 'mutate-send':
        case 'delegate-send':
          if (!isChatPage) {
            return {
              selectors: [
                '[data-guide-anchor="sidebar-return-chat"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: step.title,
              body: '先点这里回到刚才的对话页面，再继续发消息。',
            };
          }
          if (isPrefilledNow) {
            return {
              selectors: [
                '[data-guide-anchor="chat-send-button"]',
                '[data-guide-anchor="chat-composer"]',
              ],
              placement: 'top',
              title: '点击右下角发送按钮（↑）发出消息',
              body:
                step.id === 'delegate-send'
                  ? '示例已填入！点击高亮的圆形发送按钮（↑）或按 Enter 发出，完成后会带您去右上角「展开上下文面板 → 项目文件」查看 interview-followup.md。'
                  : '示例已填入输入框！直接点击高亮的圆形发送按钮（↑）或按 Enter 发出，等待大模型真实处理并回复。',
            };
          }
          return {
            selectors: ['[data-guide-anchor="chat-composer"]'],
            placement: 'top',
            title: step.title,
            body: step.instruction,
          };

        case 'inspect-memory-v1':
          if (isMemoryPage) {
            if (memoryConflictState.count > 0) {
              if (!memoryConflictState.tabActive) {
                return {
                  selectors: [
                    '[data-guide-anchor="memory-tab-conflicted"]',
                    '[data-guide-anchor="memory-content"]',
                  ],
                  placement: 'bottom',
                  title: `检测到 ${memoryConflictState.count} 条语义冲突待处理！`,
                  body: '记忆库中已有同类规则，系统自动把新写入的矛盾条目拦截到了「冲突待处理」（未覆盖原有生效规则）。点高亮的「冲突待处理」标签查看并裁决。',
                };
              }
              return {
                selectors: [
                  '[data-guide-anchor="memory-conflict-resolver"]',
                  '[data-guide-anchor="memory-tab-conflicted"]',
                  '[data-guide-anchor="sidebar-return-chat"]',
                ],
                placement: 'top',
                title: '查看冲突记忆并一键裁决',
                body: '点左侧冲突条目，在右侧可一键选择「采纳此条」「保留并存」或「舍弃此条」。处理完后点左侧会话（或下方按钮）回到对话继续体验。',
              };
            }
            return {
              selectors: [
                '[data-guide-anchor="memory-write-record"]',
                '[data-guide-anchor="memory-list"]',
                '[data-guide-anchor="memory-content"]',
              ],
              placement:
                matchedSelector === '[data-guide-anchor="memory-write-record"]'
                  ? 'left'
                  : 'right',
              title:
                matchedSelector === '[data-guide-anchor="memory-write-record"]'
                  ? '看「来源」与「最近修订」：这就是写入记忆的记录'
                  : '先点开刚写入的这条记忆，看它是怎么写进来的',
              body:
                matchedSelector === '[data-guide-anchor="memory-write-record"]'
                  ? '这里记下了这条记忆由哪次对话写入、何时观察到、最近修订版本。看完后点左侧高亮会话回到对话，继续测试冲突决策。'
                  : '点高亮列表里刚生成的记忆条目，右侧会显示它的来源、观察时间与修订记录，也就是刚才「写入记忆」这一步留下的痕迹。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="nav-memory"]',
              '[data-guide-anchor="nav-advanced"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title:
              matchedSelector === '[data-guide-anchor="nav-memory"]'
                ? '点这里进入「记忆」页'
                : '点这里去「记忆」页看变化',
            body:
              matchedSelector === '[data-guide-anchor="nav-memory"]'
                ? '点高亮的「记忆」，亲眼核验刚才写入的长期规则条目与版本号 v1。'
                : '米饭已把规则写入真实记忆库！先点左侧「高级功能」，再点里面的「记忆」去看变化。',
          };

        case 'inspect-memory-scope':
          if (isMemoryPage) {
            if (memoryConflictState.count > 0) {
              if (!memoryConflictState.tabActive) {
                return {
                  selectors: [
                    '[data-guide-anchor="memory-tab-conflicted"]',
                    '[data-guide-anchor="memory-content"]',
                  ],
                  placement: 'bottom',
                  title: `冲突已拦截！发现 ${memoryConflictState.count} 条待处理冲突`,
                  body: '矛盾规则没有直接写入「生效中」（保护了您的原规则），而是自动归入高亮的「冲突待处理」标签。点这里进去一键裁决！',
                };
              }
              return {
                selectors: [
                  '[data-guide-anchor="memory-conflict-resolver"]',
                  '[data-guide-anchor="memory-tab-conflicted"]',
                  '[data-guide-anchor="sidebar-return-chat"]',
                ],
                placement: 'top',
                title: '在右侧一键裁决这条语义冲突',
                body: '选中左侧冲突条目后，可在右侧一键选择「采纳此条（取代旧记忆）」「保留两条并存」或「舍弃此条」。裁决完点下方按钮回到对话继续！',
              };
            }
            return {
              selectors: [
                '[data-guide-anchor="sidebar-return-chat"]',
                '[data-guide-anchor="memory-content"]',
              ],
              placement: 'right',
              title: '核对完成：生效记忆保持干净',
              body: '刚才选“仅本次例外”时不会新增记忆（或您刚完成了冲突裁决），原长期规则保持干净无污染。点左侧会话（或下方按钮）回到对话继续。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="nav-memory"]',
              '[data-guide-anchor="nav-advanced"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title:
              matchedSelector === '[data-guide-anchor="nav-memory"]'
                ? '点「记忆」核对变更与冲突拦截'
                : '再去「记忆」页核对规则与冲突',
            body:
              matchedSelector === '[data-guide-anchor="nav-memory"]'
                ? '点这里验证：临时例外不会新增记忆；若触发语义冲突，矛盾规则不会直接加进「生效中」，而是暂存在「冲突待处理」标签页。'
                : '回复已完成！再点左侧「高级功能 → 记忆」核对原规则是否干净，以及冲突条目是否已被拦截到「冲突待处理」。',
          };

        case 'inspect-files':
          if (!isChatPage) {
            return {
              selectors: [
                '[data-guide-anchor="sidebar-return-chat"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: '回到对话核验落盘文件',
              body: '先点这里回到对话页，再点击会话最右上角按钮展开「项目文件」面板。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="context-panel-files"]',
              '[data-guide-anchor="chat-context-toggle"]',
            ],
            placement: 'left',
            title:
              matchedSelector === '[data-guide-anchor="context-panel-files"]'
                ? '右侧「项目文件」就是 interview-followup.md 所在位置'
                : '点会话最右上角图标展开「项目文件」',
            body:
              matchedSelector === '[data-guide-anchor="context-panel-files"]'
                ? '这里就是工作区根目录文件列表！直接点开列表里的 interview-followup.md 即可查看真实落盘内容（若当前在“工作区环境”子页，先点「项目文件」切换）。核验完点「下一步」去查跟进任务。'
                : '文件 interview-followup.md 已保存在当前工作区根目录！点击会话最右上角高亮的方框图标（展开上下文面板），就能在右侧「项目文件」列表里直接看到并点开它。',
          };

        case 'inspect-work-and-reload':
          if (isTasksPage) {
            return {
              selectors: ['[data-guide-anchor="tasks-content"]'],
              placement: 'bottom',
              title: reloadVerified
                ? 'F5 刷新持久恢复验证通过！'
                : '找到您的跟进任务，再按 F5 刷新验真',
              body: reloadVerified
                ? '刷新后您的对话、记忆条目与定时跟进任务全部无损保留，单 Dot 核心体验闭环完成！'
                : '刚才创建的跟进任务已持久化在这里（还可点「立即执行」试试主动运行）。现在按一次 F5 刷新网页验证状态不丢！',
            };
          }
          if (isGoalsPage) {
            return {
              selectors: [
                '[data-guide-anchor="goals-tasks-tab"]',
                '[data-guide-anchor="work-content"]',
              ],
              placement: 'bottom',
              title: '点「计划与例行」看刚创建的跟进任务',
              body: '这里展示您的长期目标；点高亮的「计划与例行」切换到定时任务页，即可看到刚建好的跟进任务并做刷新验真。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="nav-work"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title: '点左侧「我的工作」查看跟进任务',
            body: '点高亮的「我的工作」，去核验刚才真实落库的定时跟进任务，并测试 F5 刷新恢复。',
          };
      }
    }

    if (activeMissionId === 'team-collab') {
      switch (step.id) {
        case 'recruit-dots':
          if (quickDotState.open) {
            if (!quickDotState.preset) {
              return {
                selectors: ['[data-guide-anchor="quick-dot-presets"]'],
                placement: 'right',
                title: '第 1 步：点选一个角色模板',
                body: '点高亮的「研究员」或「挑刺审稿人」，身份、风格、工作流与工具规范会自动配齐。',
              };
            }
            if (!quickDotState.avatar) {
              return {
                selectors: ['[data-guide-anchor="quick-dot-avatar-picker"]'],
                placement: 'top',
                title: '第 2 步：选一个头像',
                body: '点高亮的任意一张头像（或点上方「上传头像」用自己的图片），这个 Dot 就会用它作为头像。',
              };
            }
            return {
              selectors: [
                '[data-guide-anchor="quick-dot-create-button"]',
                '[data-guide-anchor="quick-dot-presets"]',
              ],
              placement: 'top',
              title: '第 3 步：点击「创建并开始对话」',
              body: '模板和头像都选好了！点击高亮的「创建并开始对话」完成创建，创建后会自动进入与它的对话。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="sidebar-new-dot"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title: `点「+」招募专职 Dot（${Math.min(specialistDots.length, 2)}/2）`,
            body: '点左侧高亮的「+」（或下方快捷按钮），直接选用已初始化完整的「研究员」和「挑刺审稿人」创建 2 个专职 Dot。',
          };

        case 'create-group':
          return {
            selectors: [
              '[data-guide-anchor="create-group-form"]',
              '[data-guide-anchor="sidebar-new-group"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title:
              matchedSelector === '[data-guide-anchor="create-group-form"]'
                ? '群名已默认填好，勾选 Dot 成员后创建'
                : '点「团队群聊」旁的「+」新建群聊',
            body:
              matchedSelector === '[data-guide-anchor="create-group-form"]'
                ? '群名已自动填好（可直接改成“方案评审室”这类名字），确认勾选米饭和刚建好的 2 个专职 Dot 后点底部「创建群聊」，进入群聊即自动开始下一步。'
                : '专职 Dot 已就绪！点左侧「团队群聊」旁的高亮「+」把它们拉进同一个协作群。',
          };

        case 'mention-review':
        case 'add-constraint':
        case 'mutual-reply-discuss': {
          const isGroupPrefilledNow =
            prefilledStepKey === `${activeMissionId}:${step.id}`;
          if (!isGroupThread) {
            return {
              selectors: [
                '[data-guide-anchor="sidebar-new-group"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: step.title,
              body: '请先点左侧「团队群聊」列表进入您刚创建的群聊，再继续体验多 Dot 协同。',
            };
          }
          if (step.id === 'mutual-reply-discuss' && lastStepActionDone) {
            return {
              selectors: ['[data-guide-anchor="group-composer"]'],
              placement: 'top',
              title: '已发起自动接力讨论，等待各位 Dot 互评！',
              body: '现在无需逐个 @，观察群内 Dot 依次接力补充与反驳；点击下方「完成体验」即可收起引导并留在当前群聊继续查看。',
            };
          }
          if (step.id === 'mutual-reply-discuss' && !mutualReplyEnabled) {
            return {
              selectors: [
                '[data-guide-anchor="group-mutual-reply-enable"]',
                '[data-guide-anchor="group-mutual-reply-bar"]',
              ],
              placement: 'top',
              title: '先点击开启「允许 Dot 相互回应」',
              body: '点击高亮的「开启 · 允许 Dot 相互回应」按钮，打开后群内 Dot 会自动按轮接力讨论与反驳；开启后这里会自动带您发一个开放问题。',
            };
          }
          if (isGroupPrefilledNow) {
            return {
              selectors: [
                '[data-guide-anchor="group-send-button"]',
                '[data-guide-anchor="group-composer"]',
              ],
              placement: 'top',
              title: '点击右下角发送按钮（↑）发送到群聊',
              body:
                step.id === 'mutual-reply-discuss'
                  ? '开放问题已填入！直接点击高亮的发送按钮（↑）或按 Enter 发出，不用 @ 任何人，看 3 位 Dot 自主按轮互相回应。'
                  : '示例已填入群聊输入框！直接点击高亮的发送按钮（↑）或按 Enter 发出，发送后会自动进入下一步。',
            };
          }
          return {
            selectors: ['[data-guide-anchor="group-composer"]'],
            placement: 'top',
            title:
              step.id === 'mutual-reply-discuss'
                ? '已开启相互回应！现在提一个开放问题'
                : step.title,
            body:
              step.id === 'mutual-reply-discuss'
                ? '点下方「填入示例」（或直接输入您的开放问题，无需 @ 任何人），发送后观察各位 Dot 自主按轮互评与补充。'
                : step.instruction,
          };
        }
      }
    }

    if (activeMissionId === 'long-term-goal') {
      switch (step.id) {
        case 'open-work':
          return {
            selectors: [
              '[data-guide-anchor="nav-work"]',
              '[data-guide-anchor="sidebar-expand"]',
            ],
            placement: 'right',
            title: step.title,
            body: step.instruction,
          };

        case 'create-goal':
          if (!isGoalsPage) {
            return {
              selectors: [
                '[data-guide-anchor="nav-work"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: step.title,
              body: '先点左侧「我的工作」或下方按钮进入目标工作台，再创建 7 天长期委托。',
            };
          }
          if (prefilledStepKey === `${activeMissionId}:${step.id}`) {
            return {
              selectors: [
                '[data-guide-anchor="goals-create-submit"]',
                '[data-guide-anchor="goals-create-form"]',
              ],
              placement: 'top',
              title: '示例已填好！点击底部「创建委托」',
              body: '7 天目标、每日完成条件与 7 轮预算都已填好（可按您的真实主题修改）。点击高亮的「创建委托」提交，系统会自动启动 Day 1。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="goals-create-form"]',
              '[data-guide-anchor="goals-create-button"]',
            ],
            placement: 'left',
            title:
              matchedSelector === '[data-guide-anchor="goals-create-form"]'
                ? '核对 7 天每日契约并点「创建委托」'
                : step.title,
            body:
              matchedSelector === '[data-guide-anchor="goals-create-form"]'
                ? '目标、每日限定完成条件与 7 轮预算都可按您的真实主题自由修改；确认后点底部「创建委托」，系统会自动启动 Day 1。'
                : step.instruction,
          };

        case 'approve-day1':
          if (isChatPage) {
            return {
              selectors: [
                '[data-guide-anchor="durable-approve-button"]',
                '[data-guide-anchor="chat-composer"]',
              ],
              placement: 'bottom',
              title:
                matchedSelector ===
                '[data-guide-anchor="durable-approve-button"]'
                  ? '点击「批准此产物」通过 Day 1 成果'
                  : '等待 Day 1 成果卡片生成并点击批准',
              body:
                matchedSelector ===
                '[data-guide-anchor="durable-approve-button"]'
                  ? 'Day 1 成果已提交审核！核对卡片内容后，点击高亮的「批准此产物」按钮即可完成本轮审批，系统会自动进入下一步卡点反馈。'
                  : 'Day 1 正在生成阶段成果卡片（约需几秒），卡片出现后直接点击里面的「批准此产物」即可自动进入下一步。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="goals-open-session"]',
              '[data-guide-anchor="work-content"]',
            ],
            placement: 'bottom',
            title:
              guidedGoalStatus === 'waiting_for_approval'
                ? 'Day 1 成果等您审批！请先点「查看工作与审批」'
                : 'Day 1 已自动启动！进专属会话审批成果',
            body:
              guidedGoalStatus === 'waiting_for_approval'
                ? '本轮尚未审批，审批通过前无法推进下一轮。点高亮的「查看工作与审批」进去批准 Day 1 成果。'
                : '同一个长目标的 7 天推进共用这个独立专属会话（不污染主对话）。点高亮的「查看工作与审批」进去查看并批准 Day 1 成果。',
          };

        case 'feedback-day1': {
          const isFeedbackPrefilled =
            prefilledStepKey === `${activeMissionId}:${step.id}`;
          if (isChatPage) {
            if (isFeedbackPrefilled) {
              return {
                selectors: [
                  '[data-guide-anchor="chat-send-button"]',
                  '[data-guide-anchor="chat-composer"]',
                ],
                placement: 'top',
                title: '点击右下角发送按钮（↑）发送 Day 1 反馈',
                body: '卡点反馈已填入输入框！直接点击高亮的圆形发送按钮（↑）或按 Enter 发出，米饭会记录您的卡点并准备重排 Day 2，之后点「回我的工作」推进 Day 2。',
              };
            }
            return {
              selectors: ['[data-guide-anchor="chat-composer"]'],
              placement: 'top',
              title: '发送 Day 1 真实卡点，给 Day 2 接力',
              body: 'Day 1 成果已批准留档！点下方「填入 Day 1 反馈示例」（或输入您的真实卡点），再点右下角发送按钮（↑）发出；发完后点「回我的工作」推进 Day 2。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="goals-open-session"]',
              '[data-guide-anchor="work-content"]',
            ],
            placement: 'bottom',
            title: '去专属会话留下 Day 1 卡点反馈（或直接推进 Day 2）',
            body: '您可以点「查看工作与审批」进去发一条 Day 1 卡点给 Day 2，也可以直接点「下一步」推进 Day 2。',
          };
        }

        case 'advance-day2':
          if (!isGoalsPage) {
            return {
              selectors: [
                '[data-guide-anchor="nav-work"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: step.title,
              body: '先点左侧「我的工作」（或下方快捷按钮）回到刚创建的 7 天目标，推进 Day 2。',
            };
          }
          if (
            guidedGoalStatus === 'waiting_for_approval' ||
            guidedGoalHasActiveRun
          ) {
            return {
              selectors: [
                '[data-guide-anchor="goals-open-session"]',
                '[data-guide-anchor="work-content"]',
              ],
              placement: 'bottom',
              title:
                guidedGoalStatus === 'waiting_for_approval'
                  ? '请先审批 Day 1 成果，再推进 Day 2'
                  : 'Day 1 还在后台执行中，稍等片刻',
              body:
                guidedGoalStatus === 'waiting_for_approval'
                  ? '检测到 Day 1 成果还未审批，请先点「查看工作与审批」完成批准，回来就能直接点「继续下一轮」推进 Day 2。'
                  : 'Day 1 尚未执行完，您可以点「查看工作与审批」实时查看进展，完成后即可推进 Day 2。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="goals-resume-button"]',
              '[data-guide-anchor="goals-run-step"]',
              '[data-guide-anchor="work-content"]',
            ],
            placement: 'top',
            title:
              matchedSelector === '[data-guide-anchor="goals-resume-button"]'
                ? '点「继续下一轮」发起 Day 2（2/7 轮）'
                : step.title,
            body:
              matchedSelector === '[data-guide-anchor="goals-resume-button"]'
                ? 'Day 1 已审批留档！直接点高亮的「继续下一轮」就会在同一专属会话里发起 Day 2，自动接住 Day 1 成果与您的卡点反馈。'
                : step.instruction,
          };

        case 'control-and-reload':
          if (!isGoalsPage) {
            return {
              selectors: [
                '[data-guide-anchor="nav-work"]',
                '[data-guide-anchor="sidebar-expand"]',
              ],
              placement: 'right',
              title: step.title,
              body: '先回到「我的工作」查看当前目标状态，再体验暂停/继续与 F5 刷新验真。',
            };
          }
          return {
            selectors: [
              '[data-guide-anchor="goals-status-controls"]',
              '[data-guide-anchor="work-content"]',
            ],
            placement: 'top',
            title: reloadVerified
              ? 'F5 刷新持久恢复验证通过！'
              : step.title,
            body: reloadVerified
              ? '刷新后 7 天目标、执行预算计数、成果回执与历史执行记录全部无损保留，点「下一步」完成收尾。'
              : step.instruction,
          };

        case 'wrap-up':
          return {
            selectors: [
              '[data-guide-anchor="goals-complete-button"]',
              '[data-guide-anchor="goals-status-controls"]',
              '[data-guide-anchor="work-content"]',
            ],
            placement: 'top',
            title: step.title,
            body: step.instruction,
          };
      }
    }

    return null;
  }, [
    mission,
    step,
    activeMissionId,
    isChatPage,
    isMemoryPage,
    isGoalsPage,
    isTasksPage,
    isBotGroupsIndex,
    isGroupThread,
    isGuidedGoalSession,
    matchedSelector,
    prefilledStepKey,
    location.pathname,
    reloadVerified,
    specialistDots.length,
    guidedGoalStatus,
    guidedGoalHasActiveRun,
    lastStepActionDone,
    memoryConflictState.count,
    memoryConflictState.tabActive,
    mutualReplyEnabled,
    quickDotState.open,
    quickDotState.preset,
    quickDotState.avatar,
  ]);

  const recalc = useCallback(() => {
    const conflictTab = document.querySelector<HTMLElement>(
      '[data-guide-anchor="memory-tab-conflicted"]',
    );
    const nextConflictCount = conflictTab
      ? Number(conflictTab.getAttribute('data-conflict-count') || '0') || 0
      : 0;
    const nextConflictTabActive =
      conflictTab?.getAttribute('data-tab-active') === 'true';
    setMemoryConflictState((prev) =>
      prev.count === nextConflictCount &&
      prev.tabActive === nextConflictTabActive
        ? prev
        : { count: nextConflictCount, tabActive: nextConflictTabActive },
    );

    const mutualBar = document.querySelector<HTMLElement>(
      '[data-guide-anchor="group-mutual-reply-bar"]',
    );
    const nextMutualEnabled =
      mutualBar?.getAttribute('data-mutual-reply-enabled') === 'true';
    setMutualReplyEnabled((prev) =>
      prev === nextMutualEnabled ? prev : nextMutualEnabled,
    );

    const quickDotPresets = document.querySelector<HTMLElement>(
      '[data-guide-anchor="quick-dot-presets"]',
    );
    const nextQuickDotOpen =
      (quickDotPresets?.getBoundingClientRect().width ?? 0) > 0;
    const nextQuickDotPreset = Boolean(
      quickDotPresets?.querySelector('button[aria-pressed="true"]'),
    );
    const nextQuickDotAvatar =
      document
        .querySelector<HTMLElement>(
          '[data-guide-anchor="quick-dot-avatar-picker"]',
        )
        ?.getAttribute('data-avatar-selected') === 'true';
    setQuickDotState((prev) =>
      prev.open === nextQuickDotOpen &&
      prev.preset === nextQuickDotPreset &&
      prev.avatar === nextQuickDotAvatar
        ? prev
        : {
            open: nextQuickDotOpen,
            preset: nextQuickDotPreset,
            avatar: nextQuickDotAvatar,
          },
    );

    const hasModal = Boolean(
      document.querySelector(
        '[data-slot="alert-dialog-content"], [role="alertdialog"]',
      ),
    );
    setModalDialogOpen(hasModal);
    if (!anchorTarget || minimized || hasModal) {
      setBox(null);
      return;
    }
    const found = findVisibleTarget(anchorTarget.selectors);
    setMatchedSelector(found?.selector ?? null);

    if (found && found.element !== lastScrolledTargetRef.current) {
      lastScrolledTargetRef.current = found.element;
      const r = found.rect;
      if (r.top < 0 || r.bottom > window.innerHeight) {
        found.element.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        for (const id of scrollSettleTimersRef.current) {
          window.clearTimeout(id);
        }
        scrollSettleTimersRef.current = [
          window.setTimeout(() => recalc(), 220),
          window.setTimeout(() => recalc(), 460),
        ];
      }
    }

    const popRect = popoverRef.current?.getBoundingClientRect();
    const popW = popRect?.width && popRect.width > 120 ? popRect.width : 324;
    const popH = popRect?.height && popRect.height > 80 ? popRect.height : 196;

    const next = computePosition(
      found?.rect ?? null,
      anchorTarget.placement,
      popW,
      popH,
    );
    next.matchedSelector = found?.selector ?? null;
    setBox(next);
  }, [anchorTarget, minimized]);

  useEffect(() => {
    lastScrolledTargetRef.current = null;
  }, [activeMissionId, stepIndex]);

  useLayoutEffect(() => {
    recalc();
    const raf = requestAnimationFrame(() => recalc());
    return () => cancelAnimationFrame(raf);
  }, [
    recalc,
    location.pathname,
    location.search,
    stepIndex,
    anchorTarget?.title,
    anchorTarget?.body,
    reloadVerified,
  ]);

  useEffect(() => {
    if (!activeMissionId || minimized) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        recalc();
      });
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'class',
        'style',
        'hidden',
        'data-state',
        'aria-expanded',
        'aria-pressed',
        'disabled',
        'data-avatar-selected',
        'data-conflict-count',
        'data-has-conflicts',
        'data-tab-active',
      ],
    });
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(schedule)
        : null;
    if (resizeObserver && popoverRef.current) {
      resizeObserver.observe(popoverRef.current);
    }
    const scrollRoot = document.querySelector<HTMLElement>(
      '[data-app-scroll-root="true"]',
    );
    if (resizeObserver && scrollRoot) {
      resizeObserver.observe(scrollRoot);
    }
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    document.addEventListener('transitionend', schedule, true);
    document.addEventListener('animationend', schedule, true);
    const settleTimer1 = window.setTimeout(schedule, 240);
    const settleTimer2 = window.setTimeout(schedule, 520);
    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      document.removeEventListener('transitionend', schedule, true);
      document.removeEventListener('animationend', schedule, true);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      for (const id of scrollSettleTimersRef.current) {
        window.clearTimeout(id);
      }
      scrollSettleTimersRef.current = [];
      if (raf) cancelAnimationFrame(raf);
    };
  }, [activeMissionId, minimized, recalc, stepIndex]);

  if (!mission || !step || !anchorTarget || modalDialogOpen) return null;

  const isLastStep = stepIndex === mission.steps.length - 1;
  const homeEntry =
    (activeGroupJid && chatGroups[activeGroupJid]
      ? ([activeGroupJid, chatGroups[activeGroupJid]] as const)
      : null) ??
    Object.entries(chatGroups).find(([, g]) => g.is_home) ??
    Object.entries(chatGroups)[0];
  const homeOnlyEntry =
    Object.entries(chatGroups).find(([, g]) => g.is_home) ??
    Object.entries(chatGroups)[0];
  const newSessionUrl = homeOnlyEntry?.[1]?.folder
    ? `/chat/${encodeURIComponent(homeOnlyEntry[1].folder)}?new=1`
    : '/bots?new=1';
  const fallbackChatUrl =
    lastChatUrl ||
    (homeEntry?.[1]?.folder
      ? `/chat/${encodeURIComponent(homeEntry[1].folder)}`
      : '/bots?new=1');

  const sampleText =
    activeMissionId === 'team-collab'
      ? step.id === 'mention-review'
        ? dynamicTeamPrompts.mentionReview
        : step.id === 'add-constraint'
          ? dynamicTeamPrompts.addConstraint
          : step.id === 'mutual-reply-discuss'
            ? dynamicTeamPrompts.mutualReply
            : undefined
      : step.samplePrompt;

  const handlePrefillChat = (text: string) => {
    queuePrefill('chat', text);
    if (activeMissionId && step) {
      setPrefilledStepKey(`${activeMissionId}:${step.id}`);
    }
    if (!isChatPage) {
      navigate(fallbackChatUrl);
    }
  };

  const handlePrefillGroup = (text: string) => {
    if (!isGroupThread) {
      navigate('/bot-groups');
      return;
    }
    queuePrefill('group', text);
    if (activeMissionId && step) {
      setPrefilledStepKey(`${activeMissionId}:${step.id}`);
    }
  };

  const goalReturnUrl = guidedGoalId
    ? `/goals?goal=${encodeURIComponent(guidedGoalId)}`
    : '/goals';

  const handlePrefillGoalSample = () => {
    queueGoalPrefill(LONG_TERM_GOAL_SAMPLE_DRAFT);
    if (activeMissionId && step) {
      setPrefilledStepKey(`${activeMissionId}:${step.id}`);
    }
    if (!isGoalsPage) {
      navigate('/goals');
    }
  };

  if (minimized) {
    return createPortal(
      <button
        type="button"
        data-guided-coachmark="true"
        onClick={toggleMinimized}
        className="pointer-events-auto fixed right-5 bottom-5 z-[70] inline-flex items-center gap-2 rounded-full border border-primary/35 bg-background px-3.5 py-2 text-xs font-medium text-foreground shadow-lg transition-colors hover:bg-brand-50 cursor-pointer"
        aria-label="展开实操引导弹窗"
      >
        <Compass className="size-3.5 text-primary" />
        <span>
          {mission.badge} {stepIndex + 1}/{mission.steps.length} · 展开提示
        </span>
      </button>,
      document.body,
    );
  }

  const targetRect = box?.targetRect ?? null;
  const popX = box?.x ?? 20;
  const popY = box?.y ?? 20;
  const popWidth = box?.width ?? 324;
  const placement = box?.placement ?? 'top';
  const arrowOffset = box?.arrowOffset ?? 32;

  return createPortal(
    <>
      {/* Non-blocking pulsing spotlight ring around the exact target element */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[65] rounded-xl border-2 border-primary shadow-[0_0_0_4px_rgba(15,118,110,0.22)] transition-all duration-200 ease-out"
          style={{
            left: Math.max(2, targetRect.left - 4),
            top: Math.max(2, targetRect.top - 4),
            width: targetRect.width + 8,
            height: targetRect.height + 8,
          }}
        />
      )}

      {/* Anchored contextual coachmark popover */}
      <aside
        ref={popoverRef}
        data-guided-coachmark="true"
        role="dialog"
        aria-modal="false"
        aria-label="实操引导提示"
        className="pointer-events-auto fixed z-[70] rounded-xl border border-primary/35 bg-background p-3.5 text-foreground shadow-xl transition-[left,top] duration-200 ease-out"
        style={{
          left: popX,
          top: popY,
          width: popWidth,
        }}
      >
        {/* Directional pointer arrow facing the highlighted target */}
        {targetRect && placement === 'right' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-[7px] size-3 rotate-45 border-b border-l border-primary/35 bg-background"
            style={{ top: arrowOffset - 6 }}
          />
        )}
        {targetRect && placement === 'left' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-[7px] size-3 rotate-45 border-r border-t border-primary/35 bg-background"
            style={{ top: arrowOffset - 6 }}
          />
        )}
        {targetRect && placement === 'top' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[7px] size-3 rotate-45 border-b border-r border-primary/35 bg-background"
            style={{ left: arrowOffset - 6 }}
          />
        )}
        {targetRect && placement === 'bottom' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[7px] size-3 rotate-45 border-l border-t border-primary/35 bg-background"
            style={{ left: arrowOffset - 6 }}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary shrink-0">
              <Compass className="size-3" />
              {mission.badge}
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {stepIndex + 1} / {mission.steps.length}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleMinimized}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="收起提示弹窗"
              title="暂时收起"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={dismissMission}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="关闭实操引导"
              title="结束引导"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Title & Body */}
        <h3 className="mt-2 text-sm font-semibold leading-snug text-foreground">
          {anchorTarget.title}
        </h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {anchorTarget.body}
        </p>

        {/* Live status badge for F5 reload verification */}
        {((activeMissionId === 'personal-loop' &&
          step.id === 'inspect-work-and-reload') ||
          (activeMissionId === 'long-term-goal' &&
            step.id === 'control-and-reload')) &&
          reloadVerified && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" />
              已通过 F5 刷新持久恢复验证
            </div>
          )}

        {/* Contextual primary actions */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {activeMissionId === 'personal-loop' &&
            step.composerTarget === 'chat' &&
            sampleText && (
              <button
                type="button"
                onClick={() => handlePrefillChat(sampleText)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <ClipboardEdit className="size-3.5" />
                <span>{isChatPage ? '填入示例' : '回对话并填入'}</span>
              </button>
            )}

          {activeMissionId === 'personal-loop' &&
            step.altSamplePrompt &&
            step.altSampleLabel && (
              <button
                type="button"
                onClick={() => handlePrefillChat(step.altSamplePrompt!)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover cursor-pointer"
              >
                <RotateCcw className="size-3" />
                <span>{step.altSampleLabel}</span>
              </button>
            )}

          {activeMissionId === 'personal-loop' &&
            (step.id === 'inspect-memory-v1' ||
              step.id === 'inspect-memory-scope') &&
            !isMemoryPage && (
              <button
                type="button"
                onClick={() => navigate('/memory')}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <span>直接去「记忆」页</span>
                <ArrowRight className="size-3" />
              </button>
            )}

          {activeMissionId === 'personal-loop' &&
            (step.id === 'inspect-memory-v1' ||
              step.id === 'inspect-memory-scope') &&
            isMemoryPage && (
              <button
                type="button"
                onClick={() => navigate(fallbackChatUrl)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <span>看完了，回到对话</span>
                <ArrowRight className="size-3" />
              </button>
            )}

          {activeMissionId === 'personal-loop' &&
            step.id === 'inspect-work-and-reload' &&
            (isTasksPage || isGoalsPage) &&
            !reloadVerified && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>立即刷新验真</span>
              </button>
            )}

          {activeMissionId === 'team-collab' &&
            step.id === 'recruit-dots' &&
            !quickDotState.open && (
              <>
                <button
                  type="button"
                  onClick={() => quickBot?.showPreset('研究员')}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    hasResearcher
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'bg-primary text-primary-foreground hover:bg-primary/90'
                  }`}
                >
                  {hasResearcher ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  <span>{hasResearcher ? '已有研究员' : '选「研究员」'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickBot?.showPreset('挑刺审稿人')}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    hasReviewer
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : hasResearcher
                        ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                        : 'border border-border bg-surface text-foreground hover:bg-surface-hover'
                  }`}
                >
                  {hasReviewer ? (
                    <Check className="size-3.5" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  <span>
                    {hasReviewer ? '已有审稿人' : '选「挑刺审稿人」'}
                  </span>
                </button>
              </>
            )}

          {activeMissionId === 'team-collab' &&
            step.composerTarget === 'group' &&
            sampleText &&
            isGroupThread &&
            (step.id !== 'mutual-reply-discuss' || mutualReplyEnabled) && (
              <button
                type="button"
                onClick={() => handlePrefillGroup(sampleText)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <ClipboardEdit className="size-3.5" />
                <span>填入示例</span>
              </button>
            )}

          {activeMissionId === 'long-term-goal' &&
            step.id === 'open-work' &&
            !isGoalsPage && (
              <button
                type="button"
                onClick={() => navigate('/goals')}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <span>前往「我的工作」</span>
                <ArrowRight className="size-3" />
              </button>
            )}

          {activeMissionId === 'long-term-goal' &&
            step.id === 'create-goal' && (
              <button
                type="button"
                onClick={handlePrefillGoalSample}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <ClipboardEdit className="size-3.5" />
                <span>
                  {isGoalsPage ? '填入 7 天示例' : '前往并填入 7 天示例'}
                </span>
              </button>
            )}

          {activeMissionId === 'long-term-goal' &&
            step.id === 'feedback-day1' &&
            isChatPage && (
              <>
                {sampleText && (
                  <button
                    type="button"
                    onClick={() => handlePrefillChat(sampleText)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
                  >
                    <ClipboardEdit className="size-3.5" />
                    <span>填入 Day 1 反馈示例</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate(goalReturnUrl)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <span>回「我的工作」</span>
                  <ArrowRight className="size-3" />
                </button>
              </>
            )}

          {activeMissionId === 'long-term-goal' &&
            (step.id === 'advance-day2' || step.id === 'control-and-reload') &&
            !isGoalsPage && (
              <button
                type="button"
                onClick={() => navigate(goalReturnUrl)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <span>回到「我的工作」</span>
                <ArrowRight className="size-3" />
              </button>
            )}

          {activeMissionId === 'long-term-goal' &&
            step.id === 'control-and-reload' &&
            isGoalsPage &&
            !reloadVerified && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>立即刷新验真</span>
              </button>
            )}
        </div>

        {/* Footer step progress dots + prev/next */}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
          <div className="flex items-center gap-1" aria-hidden="true">
            {mission.steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-4 bg-primary'
                    : idx < stepIndex
                      ? 'w-1.5 bg-emerald-500'
                      : 'w-1.5 bg-muted-foreground/25'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={prevStep}
                className="inline-flex h-7 items-center gap-0.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <ArrowLeft className="size-3" />
                <span>上一步</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLastStep) {
                  const stayInCurrentPage = activeMissionId === 'team-collab';
                  finishMission();
                  if (!stayInCurrentPage) {
                    navigate(newSessionUrl);
                  }
                } else {
                  nextStep();
                }
              }}
              className={`inline-flex h-7 items-center gap-0.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                isLastStep && reloadVerified
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-border bg-background text-foreground hover:bg-surface-hover'
              }`}
            >
              <span>{isLastStep ? '完成体验' : '下一步'}</span>
              {!isLastStep && <ArrowRight className="size-3" />}
            </button>
          </div>
        </div>
      </aside>
    </>,
    document.body,
  );
}
