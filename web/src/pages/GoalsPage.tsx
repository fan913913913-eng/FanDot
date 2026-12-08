import { BotIdentityAvatar } from '../components/common/BotIdentityAvatar';
import {
  botWorkAvatarState,
  memberIdentity,
} from '../components/common/bot-avatar/product-state';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { workTitle } from '../utils/work-title';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  PauseCircle,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useGuidedMissionStore } from '../stores/guidedMission';
import { useBotGroup } from '../features/bot-groups/useBotGroup';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { TeamHome } from '../features/team/TeamHome';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '../components/ui/sheet';
import type { ReactNode, RefObject } from 'react';
import { api, apiFetch, type ApiError } from '../api/client';
import { useAuthStore } from '../stores/auth';
import { useGroupsStore } from '../stores/groups';
import {
  goalStatusLabels,
  type GoalStatus,
  type PersonalGoal,
} from '../stores/goals';
import type { ScheduledTask, TaskRun } from '../stores/tasks';
import {
  acknowledgeTaskRunKey,
  getPendingTaskRunKey,
} from '../utils/task-run-idempotency';
import { extractErrorMessage } from '../utils/error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { GithubRoutines } from '@/components/goals/GithubRoutines';
import { DeviceNodes } from '@/components/goals/DeviceNodes';
import { PersonalMemory } from '@/components/goals/PersonalMemory';

type Detail = {
  goal: PersonalGoal;
  tasks: ScheduledTask[];
  executions: TaskRun[];
  device_evidence?: { request_id: string; path: string; verified: boolean }[];
  managed_execution?: boolean;
  runtime_kind?: string | null;
  evidence?: Array<{ evidence: Array<{ artifact_id: string }> }>;
};
const executionLabels: Record<string, string> = {
  queued: '排队中',
  running: '执行中',
  recovering: '恢复中',
  retry_wait: '等待重试',
  success: '成功',
  failed: '失败',
  cancelled: '已取消',
  missed: '已跳过',
  delivered: '已交付',
  error: '失败',
};
const scheduleLabels: Record<string, string> = {
  cron: '定时',
  interval: '间隔',
  once: '一次',
};
const taskLabels: Record<string, string> = {
  active: '例行已启用',
  paused: '已暂停',
  completed: '已结束',
  parsing: '解析中',
};
const fieldClass =
  'w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 min-h-11';
const selectFieldClass = `${fieldClass} h-11`;
const inputFieldClass = 'h-11 bg-background px-3.5 py-2 text-sm';
const fieldLabelClass = 'block text-sm font-medium text-foreground';

const GOAL_TEMPLATES = [
  {
    title: '架构调研与证据报告',
    subtitle: '按预算多轮调研，生成经审批核验的成果报告',
    objective:
      '调研当前项目的关键架构边界与改进点，并输出一份可审阅的评估报告',
    criteria:
      '生成包含现状、风险与改进建议的结构化报告\n列出可验证的文件或依据引用',
    next_action: '先通读项目文档与核心代码目录，整理第一版大纲',
    budget: 3,
  },
  {
    title: '代码库质量与风险巡检',
    subtitle: '分步扫描边界问题与测试缺口，输出修复优先级',
    objective:
      '排查当前工作区的高风险逻辑、错误处理缺口与回归盲区，汇总修复优先级',
    criteria:
      '输出按严重级别排序的问题清单\n每项问题附带定位路径与最小修复建议',
    next_action: '盘点关键入口与现有测试覆盖情况，定位高风险模块',
    budget: 4,
  },
  {
    title: '阶段进展整理与交付',
    subtitle: '梳理近期改动与未闭环事项，完成后可沉淀进长期记忆',
    objective: '整理近期工作进展、未闭环事项与下一步计划，形成简明交付纪要',
    criteria: '汇总已完成项与遗留风险\n给出下一阶段可执行动作清单',
    next_action: '检查当前工作区变更与历史记录，起草进展摘要',
    budget: 2,
  },
] as const;
type GoalDraft = {
  title: string;
  subtitle?: string;
  objective: string;
  criteria: string;
  next_action: string;
  budget: number;
};

export function GoalsPage() {
  const [searchParams] = useSearchParams();
  const [workFilter, setWorkFilter] = useState(
    searchParams.get('view') === 'attention' ? 'attention' : 'all',
  );
  const detailOrigin = useRef<HTMLElement | null>(null);
  const createOrigin = useRef<HTMLButtonElement | null>(null);
  const [detailOpen, setDetailOpen] = useState(
    () => !!searchParams.get('goal'),
  );
  const desktop = useMediaQuery('(min-width: 1101px)');
  const ignoreActivity = useCallback(() => {}, []);
  const [goals, setGoals] = useState<PersonalGoal[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [disabled, setDisabled] = useState(false);
  const [workspaceDenied, setWorkspaceDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [templateDraft, setTemplateDraft] = useState<GoalDraft | null>(null);
  const [draftNonce, setDraftNonce] = useState(0);
  const [retryCreate, setRetryCreate] = useState(false);
  const navigate = useNavigate();
  const startMission = useGuidedMissionStore((s) => s.startMission);
  const pendingGoalPrefill = useGuidedMissionStore((s) => s.pendingGoalPrefill);
  const activeMissionId = useGuidedMissionStore((s) => s.activeMissionId);
  const [workspaceJid, setWorkspaceJid] = useState('');
  const [runtimeChoice, setRuntimeChoice] = useState<'' | 'cloudflare-durable'>(
    '',
  );
  const [cloudAvailable, setCloudAvailable] = useState(false);
  const [cloudMaxRuns, setCloudMaxRuns] = useState(100);
  const [confirm, setConfirm] = useState<'cancelled' | 'completed' | null>(
    null,
  );
  const selected = useRef<string | null>(null);
  const sequence = useRef(0);
  const createAttempt = useRef<{
    key: string;
    payload: Record<string, unknown>;
  } | null>(null);
  const formId = useId();
  const groups = useGroupsStore((s) => s.groups);
  const loadGroups = useGroupsStore((s) => s.loadGroups);
  const userId = useAuthStore((s) => s.user?.id);
  useEffect(() => {
    if (!workspaceJid || !groups[workspaceJid])
      setWorkspaceJid(
        Object.keys(groups).find((jid) => jid.startsWith('web:')) ?? '',
      );
  }, [groups, workspaceJid]);
  useEffect(() => {
    let current = true;
    setCloudAvailable(false);
    if (userId && workspaceJid)
      void api
        .get<{ cloud_enabled?: boolean; cloud_max_runs?: number }>(
          `/api/goals/availability?workspace_jid=${encodeURIComponent(workspaceJid)}`,
        )
        .then((result) => {
          if (!current || useAuthStore.getState().user?.id !== userId) return;
          setCloudAvailable(result.cloud_enabled === true);
          setCloudMaxRuns(
            Number.isSafeInteger(result.cloud_max_runs) &&
              result.cloud_max_runs! > 0
              ? result.cloud_max_runs!
              : 100,
          );
        })
        .catch(() => {
          if (current) setCloudAvailable(false);
        });
    return () => {
      current = false;
    };
  }, [userId, workspaceJid]);

  useEffect(() => {
    if (!pendingGoalPrefill) return;
    const consumed = useGuidedMissionStore.getState().consumeGoalPrefill();
    if (!consumed) return;
    setTemplateDraft(consumed.draft);
    setDraftNonce((n) => n + 1);
    setDetailOpen(false);
    setShowCreate(true);
  }, [pendingGoalPrefill]);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const list = await api.get<{ goals: PersonalGoal[] }>('/api/goals');
      if (request !== sequence.current) return;
      setGoals(list.goals);
      setDisabled(false);
      if (!list.goals.some((goal) => goal.id === selected.current))
        selected.current = list.goals[0]?.id ?? null;
      const id = selected.current;
      const [next, available] = await Promise.all([
        id
          ? api.get<Detail>(`/api/goals/${encodeURIComponent(id)}`)
          : Promise.resolve(null),
        api.get<{ tasks: ScheduledTask[] }>('/api/tasks'),
      ]);
      if (request !== sequence.current) return;
      setDetail(next);
      setTasks(available.tasks);
      setWorkspaceDenied(false);
    } catch (err) {
      if (request !== sequence.current) return;
      if ([403, 404].includes((err as ApiError).status)) {
        setWorkspaceDenied(true);
        setGoals([]);
        setDetail(null);
        setTasks([]);
      }
      if ((err as ApiError).status === 404) setDisabled(true);
      else setError(extractErrorMessage(err));
    }
  }, []);
  const attentionView = searchParams.get('view') === 'attention';
  useEffect(() => {
    if (attentionView) {
      setWorkFilter('attention');
      setDetailOpen(false);
    }
  }, [attentionView]);
  const requestedGoal = searchParams.get('goal');
  useEffect(() => {
    if (requestedGoal) {
      selected.current = requestedGoal;
      setDetailOpen(true);
      void reload();
    }
  }, [requestedGoal, reload]);
  useEffect(() => {
    void loadGroups();
    void reload();
    const refresh = () => {
      if (document.visibilityState !== 'hidden') void reload();
    };
    const interval = setInterval(refresh, 5_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      sequence.current++;
      clearInterval(interval);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadGroups, reload]);

  async function mutate(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setConfirm(null);
    } catch (err) {
      setError(extractErrorMessage(err));
      setConfirm(null);
    } finally {
      await reload();
      setBusy(false);
    }
  }
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!createAttempt.current) {
      const form = new FormData(event.currentTarget);
      createAttempt.current = {
        key: crypto.randomUUID(),
        payload: {
          workspace_jid: String(form.get('workspace')),
          objective: String(form.get('objective')),
          completion_criteria: String(form.get('criteria'))
            .split('\n')
            .map((value) => value.trim())
            .filter(Boolean),
          budget_max_runs: Number(form.get('budget')),
          next_action: String(form.get('next_action')),
          ...(runtimeChoice ? { runtime: runtimeChoice } : {}),
        },
      };
    }
    setBusy(true);
    setError(null);
    try {
      const attempt = createAttempt.current;
      const result = await apiFetch<{ goal: PersonalGoal }>('/api/goals', {
        method: 'POST',
        headers: { 'Idempotency-Key': attempt.key },
        body: JSON.stringify(attempt.payload),
      });
      selected.current = result.goal.id;
      setWorkFilter('all');
      setDetailOpen(true);
      createAttempt.current = null;
      setRetryCreate(false);
      setTemplateDraft(null);
      setShowCreate(false);
      await reload();
      useGuidedMissionStore
        .getState()
        .notifyGoalEvent('created', result.goal.id, result.goal.session_id);
    } catch (err) {
      const status = (err as ApiError).status;
      if (status === 0 || status === 408 || status >= 500) setRetryCreate(true);
      else {
        createAttempt.current = null;
        setRetryCreate(false);
      }
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const goal = detail?.goal;
  const teamState = useBotGroup(goal?.team?.group_id);
  const filteredGoals = goals.filter(
    (item) =>
      workFilter === 'all' ||
      (workFilter === 'running'
        ? ['pending', 'running'].includes(item.status)
        : workFilter === 'completed'
          ? item.status === 'completed'
          : workFilter === 'cancelled'
            ? item.status === 'cancelled'
            : [
                'waiting_for_input',
                'waiting_for_approval',
                'waiting_for_device',
                'failed',
              ].includes(item.status)),
  );
  const teamMembers =
    goal?.team &&
    teamState.verified &&
    teamState.snapshot?.group.id === goal.team.group_id
      ? teamState.snapshot.members.filter(
          (member) =>
            member.kind === 'bot' &&
            member.state === 'active' &&
            (member.subject_id === goal.team!.chief_profile_id ||
              goal.team!.bot_member_ids.includes(member.id)),
        )
      : [];
  const artifacts = [
    ...new Set(
      (detail?.evidence ?? []).flatMap((row) =>
        row.evidence.map((item) => item.artifact_id),
      ),
    ),
  ];
  const terminal = goal && ['completed', 'cancelled'].includes(goal.status);
  const activeRun = detail?.managed_execution
    ? detail.executions.find((item) =>
        ['queued', 'running', 'retry_wait'].includes(item.status),
      )
    : undefined;
  const sessionHref = goal?.team
    ? `/bot-groups/${goal.team.group_id}`
    : goal?.session_id && groups[goal.workspace_jid]
      ? `/chat/${encodeURIComponent(groups[goal.workspace_jid].folder)}?agent=${encodeURIComponent(goal.session_id)}`
      : null;
  useEffect(() => {
    if (!goal) return;
    useGuidedMissionStore
      .getState()
      .syncGuidedGoalState(
        goal.id,
        goal.status,
        Boolean(activeRun),
        goal.session_id,
      );
  }, [goal, activeRun]);
  async function changeStatus(status: GoalStatus) {
    if (!goal) return;
    await mutate(async () => {
      const patch = (revision: number) =>
        api.patch(`/api/goals/${goal.id}`, { expected_revision: revision, status });
      try {
        await patch(goal.revision);
      } catch (err) {
        // A running Goal advances its own revision; retry once against the
        // current one instead of making the user click again.
        if ((err as ApiError).body?.code !== 'GOAL_REVISION_CONFLICT') throw err;
        const fresh = await api.get<Detail>(
          `/api/goals/${encodeURIComponent(goal.id)}`,
        );
        await patch(fresh.goal.revision);
      }
      if (status === 'completed') {
        const wasLongTermMission =
          useGuidedMissionStore.getState().activeMissionId === 'long-term-goal';
        useGuidedMissionStore.getState().notifyGoalEvent('completed', goal.id);
        if (
          wasLongTermMission &&
          useGuidedMissionStore.getState().activeMissionId === null
        ) {
          const homeEntry =
            Object.values(groups).find((g) => g.is_home) ??
            Object.values(groups)[0];
          navigate(
            homeEntry?.folder
              ? `/chat/${encodeURIComponent(homeEntry.folder)}?new=1`
              : '/bots?new=1',
          );
        }
      } else if (
        status === 'pending' &&
        detail?.managed_execution &&
        !activeRun
      ) {
        useGuidedMissionStore.getState().notifyGoalEvent('executed', goal.id);
      }
    });
  }
  async function run(task: ScheduledTask) {
    if (!goal || !userId) return;
    const scope = `goal:${goal.id}:${task.id}:${task.revision}`;
    const key = getPendingTaskRunKey(userId, scope);
    await mutate(async () => {
      await apiFetch(
        `/api/goals/${goal.id}/tasks/${encodeURIComponent(task.id)}/run`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: JSON.stringify({ expected_task_revision: task.revision }),
        },
      );
      acknowledgeTaskRunKey(userId, scope, key);
      useGuidedMissionStore.getState().notifyGoalEvent('executed', goal.id);
    });
  }

  return (
    <main className="min-h-full p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/chat')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-muted-foreground shadow-xs transition-colors hover:border-primary/40 hover:bg-surface-hover hover:text-foreground cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            返回对话
          </button>
        </div>
        <PageHeader
          title="我的工作"
          subtitle="持续推进的目标、需要您处理的事项与成果"
          actions={
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="刷新委托"
                onClick={() => {
                  setError(null);
                  void reload();
                }}
              >
                <RefreshCw className="size-4" />
              </Button>
              {!disabled && (
                <Button
                  variant={
                    activeMissionId === 'long-term-goal' ? 'secondary' : 'outline'
                  }
                  onClick={() => startMission('long-term-goal')}
                >
                  <Compass className="size-4 text-primary" />
                  <span className="hidden sm:inline">跟着提示体验</span>
                </Button>
              )}
              <Button
                data-guide-anchor="goals-create-button"
                onClick={(event) => {
                  createOrigin.current = event.currentTarget;
                  if (!retryCreate) setTemplateDraft(null);
                  setDetailOpen(false);
                  setShowCreate(true);
                }}
                disabled={disabled}
              >
                <Plus className="size-4" />
                {retryCreate ? '核对原提交' : '新建'}
              </Button>
            </>
          }
        />
        <nav
          aria-label="工作分类"
          data-guide-anchor="work-content"
          className="work-filter-nav"
        >
          {[
            ['all', '全部'],
            ['running', '进行中'],
            ['attention', '需要你处理'],
            ['completed', '已完成'],
            ['cancelled', '已取消'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={workFilter === id}
              onClick={() => {
                setWorkFilter(id);
                setDetailOpen(false);
              }}
            >
              {label}
            </button>
          ))}
          <Link to="/tasks" data-guide-anchor="goals-tasks-tab">
            计划与例行
          </Link>
        </nav>
        {userId && !workspaceDenied && (
          <TeamHome
            key={userId}
            ownerId={userId}
            onActivity={ignoreActivity}
            attentionOnly={workFilter === 'attention'}
            showTeamGoalAction={false}
            showGroups={false}
          />
        )}
        {error && !showCreate && (desktop || !detailOpen) && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
          >
            {error}
            {retryCreate ? '；提交结果尚未确认，请保持原内容重试。' : ''}
          </p>
        )}
        {disabled ? (
          <p role="status">此服务尚未启用个人委托。</p>
        ) : (
          <>
            <Sheet
              open={showCreate}
              onOpenChange={(value) => {
                if (!busy) setShowCreate(value);
              }}
            >
              <SheetContent
                side={desktop ? 'right' : 'bottom'}
                className="flex flex-col gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
                onInteractOutside={(event) => {
                  const target = event.target as HTMLElement | null;
                  if (target?.closest('[data-guided-coachmark="true"]')) {
                    event.preventDefault();
                  }
                }}
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  if (!detailOpen)
                    requestAnimationFrame(() => {
                      if (createOrigin.current?.isConnected)
                        createOrigin.current.focus();
                    });
                }}
              >
                <SheetHeader className="shrink-0 border-b border-border/70 px-6 py-5 pr-14">
                  <SheetTitle className="text-lg font-semibold">
                    新建目标
                  </SheetTitle>
                  <SheetDescription className="mt-1">
                    写下目标与完成条件，再开始委托。
                  </SheetDescription>
                </SheetHeader>
                <form
                  key={
                    retryCreate
                      ? 'retry-attempt'
                      : `${templateDraft?.title ?? 'blank-goal'}-${draftNonce}`
                  }
                  onSubmit={(event) => void create(event)}
                  aria-label="创建个人委托"
                  data-guide-anchor="goals-create-form"
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    {error && (
                      <p
                        role="alert"
                        className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive"
                      >
                        {error}
                        {retryCreate
                          ? '；提交结果尚未确认，请保持原内容重试。'
                          : ''}
                      </p>
                    )}
                    <fieldset
                      disabled={busy || retryCreate}
                      className="m-0 space-y-5 border-0 p-0"
                    >
                      <div className="space-y-1.5">
                        <label
                          className={fieldLabelClass}
                          htmlFor={`${formId}-objective`}
                        >
                          目标
                        </label>
                        <textarea
                          id={`${formId}-objective`}
                          name="objective"
                          defaultValue={String(
                            createAttempt.current?.payload.objective ??
                              templateDraft?.objective ??
                              '',
                          )}
                          placeholder="描述您希望持续推进的目标与最终预期产出…"
                          required
                          maxLength={16000}
                          className={`${fieldClass} min-h-28 resize-y leading-relaxed`}
                          rows={4}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          className={fieldLabelClass}
                          htmlFor={`${formId}-criteria`}
                        >
                          完成条件（每行一条）
                        </label>
                        <textarea
                          id={`${formId}-criteria`}
                          name="criteria"
                          defaultValue={
                            Array.isArray(
                              createAttempt.current?.payload
                                .completion_criteria,
                            )
                              ? createAttempt.current.payload.completion_criteria.join(
                                  '\n',
                                )
                              : (templateDraft?.criteria ?? '')
                          }
                          placeholder={
                            '例如：\n生成包含现状与风险的结构化报告\n列出可验证的文件或依据引用'
                          }
                          required
                          className={`${fieldClass} min-h-28 resize-y leading-relaxed`}
                          rows={4}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          className={fieldLabelClass}
                          htmlFor={`${formId}-next`}
                        >
                          下一步行动
                        </label>
                        <textarea
                          id={`${formId}-next`}
                          name="next_action"
                          defaultValue={String(
                            createAttempt.current?.payload.next_action ??
                              templateDraft?.next_action ??
                              '',
                          )}
                          placeholder="可选，例如：先通读项目文档与核心代码目录"
                          maxLength={4000}
                          rows={3}
                          className={`${fieldClass} min-h-24 resize-y leading-relaxed`}
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label
                            className={fieldLabelClass}
                            htmlFor={`${formId}-workspace`}
                          >
                            工作区
                          </label>
                          <select
                            id={`${formId}-workspace`}
                            name="workspace"
                            required
                            value={workspaceJid}
                            onChange={(event) => {
                              setWorkspaceJid(event.target.value);
                              setRuntimeChoice('');
                            }}
                            className={selectFieldClass}
                          >
                            {Object.entries(groups)
                              .filter(([jid]) => jid.startsWith('web:'))
                              .map(([jid, group]) => (
                                <option key={jid} value={jid}>
                                  {group.name}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            className={fieldLabelClass}
                            htmlFor={`${formId}-budget`}
                          >
                            最多执行次数
                          </label>
                          <Input
                            id={`${formId}-budget`}
                            name="budget"
                            type="number"
                            min={1}
                            max={
                              runtimeChoice === 'cloudflare-durable'
                                ? cloudMaxRuns
                                : 10000
                            }
                            defaultValue={Number(
                              createAttempt.current?.payload.budget_max_runs ??
                                templateDraft?.budget ??
                                10,
                            )}
                            required
                            className={inputFieldClass}
                          />
                        </div>
                      </div>

                      {(cloudAvailable ||
                        runtimeChoice === 'cloudflare-durable') && (
                        <div className="space-y-1.5">
                          <label
                            className={fieldLabelClass}
                            htmlFor={`${formId}-runtime`}
                          >
                            执行位置
                          </label>
                          <select
                            id={`${formId}-runtime`}
                            name="runtime"
                            className={selectFieldClass}
                            value={runtimeChoice}
                            onChange={(event) =>
                              setRuntimeChoice(
                                event.target.value === 'cloudflare-durable'
                                  ? 'cloudflare-durable'
                                  : '',
                              )
                            }
                          >
                            <option value="">当前服务</option>
                            <option
                              value="cloudflare-durable"
                              disabled={!cloudAvailable}
                            >
                              云端
                            </option>
                          </select>
                        </div>
                      )}
                    </fieldset>
                  </div>
                  <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-border/70 bg-muted/20 px-6 py-4">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setShowCreate(false)}
                    >
                      取消
                    </Button>
                    <Button
                      type="submit"
                      data-guide-anchor="goals-create-submit"
                      disabled={
                        busy ||
                        (!retryCreate &&
                          runtimeChoice === 'cloudflare-durable' &&
                          !cloudAvailable)
                      }
                    >
                      {retryCreate ? '重试原提交' : '创建委托'}
                    </Button>
                  </div>
                </form>
              </SheetContent>
            </Sheet>
            {goals.length > 0 && (
              <div
                aria-label="委托状态概览"
                className="grid grid-cols-2 gap-3 sm:grid-cols-4"
              >
                {[
                  {
                    label: '进行中委托',
                    value: goals.filter((g) =>
                      ['pending', 'running'].includes(g.status),
                    ).length,
                    filter: 'running',
                    dot: 'bg-blue-500',
                    topBar: 'border-t-2 border-t-blue-500',
                    accent: 'text-blue-700 dark:text-blue-400',
                  },
                  {
                    label: '需要你处理',
                    value: goals.filter((g) =>
                      [
                        'waiting_for_approval',
                        'waiting_for_input',
                        'waiting_for_device',
                        'failed',
                      ].includes(g.status),
                    ).length,
                    filter: 'attention',
                    dot: 'bg-amber-500',
                    topBar: 'border-t-2 border-t-amber-500',
                    accent: goals.some((g) =>
                      [
                        'waiting_for_approval',
                        'waiting_for_input',
                        'waiting_for_device',
                        'failed',
                      ].includes(g.status),
                    )
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-foreground',
                  },
                  {
                    label: '累计已推进轮次',
                    value: goals.reduce(
                      (sum, g) => sum + (g.budget_used_runs ?? 0),
                      0,
                    ),
                    filter: 'all',
                    dot: 'bg-violet-500',
                    topBar: 'border-t-2 border-t-violet-500',
                    accent: 'text-violet-700 dark:text-violet-400',
                  },
                  {
                    label: '已完成委托',
                    value: goals.filter((g) => g.status === 'completed').length,
                    filter: 'completed',
                    dot: 'bg-emerald-500',
                    topBar: 'border-t-2 border-t-emerald-500',
                    accent: 'text-emerald-600 dark:text-emerald-400',
                  },
                ].map((stat) => (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={() => {
                      setWorkFilter(stat.filter);
                      setDetailOpen(false);
                    }}
                    className={`cursor-pointer rounded-xl border border-border bg-card px-4 py-3 text-left shadow-card transition-all hover:shadow-md ${stat.topBar}`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <span className={`h-2 w-2 rounded-full ${stat.dot}`} />
                      {stat.label}
                    </span>
                    <span
                      className={`mt-1.5 block font-mono text-2xl font-semibold tabular-nums ${stat.accent}`}
                    >
                      {stat.value}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="work-layout">
              <section aria-label="委托列表" className="space-y-2.5">
                {filteredGoals.length === 0 ? (
                  goals.length > 0 || workspaceDenied || workFilter !== 'all' ? (
                    <div className="rounded-xl border border-border bg-card p-6 text-center shadow-card">
                      <p className="text-sm text-muted-foreground">
                        {goals.length
                          ? '这个分类下暂时没有目标。'
                          : '还没有委托。写下目标和完成条件后开始。'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
                      <div className="space-y-1">
                        <p className="text-base font-semibold text-foreground">
                          把需要持续推进的工作交给 Dot
                        </p>
                        <p className="text-sm leading-6 text-muted-foreground">
                          设定目标、完成条件与执行预算后，任务会在后台按步推进，关键产出经您审批核验后再交付。
                        </p>
                      </div>
                      <div
                        aria-label="委托示例模板"
                        className="space-y-2.5"
                      >
                        {GOAL_TEMPLATES.map((template, idx) => {
                          const tagColors = [
                            'border-blue-200/80 bg-blue-50 text-blue-700 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-300',
                            'border-violet-200/80 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-300',
                            'border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
                          ];
                          return (
                            <button
                              key={template.title}
                              type="button"
                              disabled={busy || retryCreate}
                              onClick={(event) => {
                                createOrigin.current = event.currentTarget;
                                setTemplateDraft(template);
                                setDetailOpen(false);
                                setShowCreate(true);
                              }}
                              className="block w-full min-h-11 rounded-xl border border-border bg-background px-4 py-3.5 text-left shadow-xs transition-all hover:border-primary/40 hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 cursor-pointer"
                            >
                              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
                                <span>{template.title}</span>
                                <span
                                  className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${tagColors[idx % tagColors.length]}`}
                                >
                                  使用模板
                                </span>
                              </span>
                              <span className="mt-1.5 block text-xs leading-5 text-muted-foreground">
                                {template.subtitle} · 预算 {template.budget} 轮
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : (
                  filteredGoals.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected.current === item.id}
                      onClick={(event) => {
                        detailOrigin.current = event.currentTarget;
                        setDetail(null);
                        selected.current = item.id;
                        setDetailOpen(true);
                        void reload();
                      }}
                      className={`work-goal-row ${selected.current === item.id ? 'is-selected' : ''}`}
                    >
                      <span className="block break-words text-sm font-medium text-foreground">
                        {workTitle(item.objective)}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.status === 'waiting_for_approval' ||
                            item.status === 'waiting_for_input' ||
                            item.status === 'waiting_for_device'
                              ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                              : item.status === 'completed'
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : item.status === 'failed'
                                  ? 'bg-destructive/10 text-destructive'
                                  : 'bg-surface text-muted-foreground'
                          }`}
                        >
                          {goalStatusLabels[item.status]}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {item.budget_used_runs}/{item.budget_max_runs} 轮
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </section>
              {goal &&
                selected.current === goal.id &&
                detail &&
                filteredGoals.some((item) => item.id === goal.id) && (
                  <WorkDetailSurface
                    open={detailOpen}
                    onOpenChange={setDetailOpen}
                    origin={detailOrigin}
                    title={workTitle(goal.objective)}
                  >
                    <section
                      aria-label="委托详情"
                      className="work-goal-detail space-y-4"
                    >
                      {error && !desktop && (
                        <p role="alert" className="text-sm text-destructive">
                          {error}
                        </p>
                      )}
                      <h2 className="break-words text-lg font-medium">
                        {workTitle(goal.objective)}
                      </h2>
                      {goal.objective.trim() !== workTitle(goal.objective) && (
                        <details className="text-sm text-muted-foreground">
                          <summary className="min-h-11 cursor-pointer py-3">
                            查看完整目标
                          </summary>
                          <p className="whitespace-pre-wrap break-words">
                            {goal.objective}
                          </p>
                        </details>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          role="status"
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-medium ${
                            goal.status === 'waiting_for_approval' ||
                            goal.status === 'waiting_for_input' ||
                            goal.status === 'waiting_for_device'
                              ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                              : goal.status === 'completed'
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : goal.status === 'failed'
                                  ? 'bg-destructive/10 text-destructive'
                                  : 'bg-brand-50 text-primary'
                          }`}
                        >
                          {goalStatusLabels[goal.status]}
                        </span>
                        <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-mono tabular-nums text-muted-foreground">
                          执行预算 {goal.budget_used_runs}/
                          {goal.budget_max_runs} 轮
                        </span>
                      </div>
                      {goal.budget_max_runs > 0 &&
                        goal.budget_max_runs <= 10 ? (
                        <div
                          aria-label={`执行轮次进度 ${goal.budget_used_runs}/${goal.budget_max_runs}`}
                          className="grid gap-1.5"
                          style={{
                            gridTemplateColumns: `repeat(${goal.budget_max_runs}, minmax(0, 1fr))`,
                          }}
                        >
                          {Array.from(
                            { length: goal.budget_max_runs },
                            (_, idx) => {
                              const roundNum = idx + 1;
                              const isCurrentActive =
                                roundNum === goal.budget_used_runs &&
                                (Boolean(activeRun) ||
                                  goal.status === 'waiting_for_approval' ||
                                  goal.status === 'waiting_for_device');
                              const isCompleted =
                                roundNum < goal.budget_used_runs ||
                                (roundNum === goal.budget_used_runs &&
                                  !isCurrentActive);
                              return (
                                <div
                                  key={roundNum}
                                  className={`rounded-md border px-1 py-1 text-center font-mono text-[10px] font-medium tabular-nums transition-colors ${
                                    isCurrentActive
                                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                      : isCompleted
                                        ? 'border-primary/35 bg-primary text-primary-foreground'
                                        : 'border-border bg-surface text-muted-foreground'
                                  }`}
                                >
                                  R{roundNum}
                                </div>
                              );
                            },
                          )}
                        </div>
                      ) : (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-hover">
                          <div
                            className="h-full rounded-full bg-primary transition-[width] duration-300"
                            style={{
                              width: `${Math.min(100, Math.round((goal.budget_used_runs / Math.max(1, goal.budget_max_runs)) * 100))}%`,
                            }}
                          />
                        </div>
                      )}
                      {!terminal && (
                        <div
                          className={`rounded-xl border px-3.5 py-3 text-sm ${
                            goal.status === 'waiting_for_approval' ||
                            goal.status === 'waiting_for_input' ||
                            goal.status === 'waiting_for_device'
                              ? 'border-amber-500/35 bg-amber-500/10 text-foreground'
                              : goal.status === 'failed'
                                ? 'border-destructive/35 bg-destructive/5 text-foreground'
                                : activeRun
                                  ? 'border-primary/30 bg-brand-50/55 dark:bg-brand-700/15 text-foreground'
                                  : 'border-border bg-surface/60 text-foreground'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              {goal.status === 'waiting_for_approval' ||
                              goal.status === 'waiting_for_input' ||
                              goal.status === 'failed' ? (
                                <AlertCircle
                                  className={`mt-0.5 size-4 shrink-0 ${
                                    goal.status === 'failed'
                                      ? 'text-destructive'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                />
                              ) : goal.status === 'waiting_for_device' ? (
                                <Clock className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                              ) : activeRun ? (
                                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
                              ) : goal.status === 'paused' ? (
                                <PauseCircle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                              ) : (
                                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                              )}
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="font-medium leading-snug">
                                  {goal.status === 'waiting_for_approval'
                                    ? '当前轮次等待你审批阶段成果'
                                    : goal.status === 'waiting_for_input'
                                      ? artifacts.length > 0
                                        ? '本轮成果已审批留档，等待你决定下一步'
                                        : '等待你补充信息后继续'
                                      : goal.status === 'waiting_for_device'
                                        ? '等待本地设备读取授权'
                                        : activeRun
                                          ? activeRun.status === 'queued'
                                            ? '当前轮次排队中，即将自动执行'
                                            : activeRun.status === 'retry_wait'
                                              ? '当前轮次等待自动重试'
                                              : '后台正在推进当前轮次…'
                                          : goal.status === 'paused'
                                            ? '目标已暂停'
                                            : goal.status === 'failed'
                                              ? '上一轮执行失败'
                                              : goal.budget_used_runs >=
                                                  goal.budget_max_runs
                                                ? '已达到最多执行次数'
                                                : '当前空闲，可推进下一轮'}
                                </p>
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                  {goal.status === 'waiting_for_approval'
                                    ? 'Dot 已提交本轮成果，请先前往专属会话审批；审批完成后即可推进下一轮。'
                                    : goal.status === 'waiting_for_input'
                                      ? artifacts.length > 0
                                        ? `点击下方「继续下一轮」可立即推进第 ${goal.budget_used_runs + 1} 轮（会沿用同一专属会话里的上下文与你的反馈），或点「核对并完成」正式签收。`
                                        : '请前往专属会话回复补充信息，然后点击下方「继续」推进下一轮。'
                                      : goal.status === 'waiting_for_device'
                                        ? '请在上方「需要你处理」或设备面板确认只读授权。'
                                        : activeRun
                                          ? '执行期间「开始执行」会暂时锁定以防重复触发，你可以进专属会话看实时产出。'
                                          : goal.status === 'paused'
                                            ? '点击下方「继续」恢复目标后，即可推进下一轮。'
                                            : goal.status === 'failed'
                                              ? '请在下方「最近执行」查看失败原因，排查后点击「继续」恢复。'
                                              : goal.budget_used_runs >=
                                                  goal.budget_max_runs
                                                ? `预设的 ${goal.budget_max_runs} 轮预算已用完，请核对成果后点击「核对并完成」。`
                                                : `已完成 ${goal.budget_used_runs}/${goal.budget_max_runs} 轮，点击下方「开始执行」推进第 ${goal.budget_used_runs + 1} 轮。`}
                                </p>
                              </div>
                            </div>
                            {sessionHref &&
                              (goal.status === 'waiting_for_approval' ||
                                goal.status === 'waiting_for_input' ||
                                Boolean(activeRun)) && (
                                <Link
                                  data-guide-anchor="goals-open-session"
                                  to={sessionHref}
                                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                                >
                                  <span>
                                    {goal.status === 'waiting_for_approval'
                                      ? '去审批成果'
                                      : goal.status === 'waiting_for_input'
                                        ? '去回复补充'
                                        : '查看实时进展'}
                                  </span>
                                  <ArrowRight className="size-3.5" />
                                </Link>
                              )}
                          </div>
                        </div>
                      )}
                      {!goal.team &&
                        detail?.runtime_kind === 'cloudflare-durable' && (
                          <p className="text-sm text-muted-foreground">
                            云端执行
                          </p>
                        )}
                      {!!detail?.device_evidence?.length && (
                        <section
                          aria-label="本地资料证据"
                          className="space-y-2 rounded-lg border p-3"
                        >
                          <h3 className="text-sm font-medium">本地资料证据</h3>
                          {detail.device_evidence.map((item) => (
                            <p key={item.request_id} className="text-sm">
                              {item.verified
                                ? '已核对本地读取'
                                : '等待本地读取回执'}
                              ：{item.path}
                            </p>
                          ))}
                        </section>
                      )}
                      {goal.team && (
                        <section aria-label="执行团队" className="space-y-2">
                          <h3 className="font-medium">团队</h3>
                          <p className="text-sm text-muted-foreground">
                            {teamMembers.length
                              ? teamMembers.map((member) => (
                                  <span
                                    key={member.id}
                                    className="mr-3 inline-flex items-center gap-1.5"
                                  >
                                    <BotIdentityAvatar
                                      bot={memberIdentity(member)}
                                      state={botWorkAvatarState(
                                        teamState.snapshot?.handoffs,
                                        member.subject_id,
                                        teamState.verified,
                                        goal.id,
                                      )}
                                      size="xs"
                                    />
                                    {member.display_name}
                                  </span>
                                ))
                              : teamState.error
                                ? '团队当前不可访问，目标历史仍保留。'
                                : '正在核对团队成员…'}
                          </p>
                        </section>
                      )}
                      {!!artifacts.length && (
                        <section
                          aria-label="成果回执"
                          className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        >
                          <h3 className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                            成果回执
                          </h3>
                          <p className="text-sm text-foreground/80">
                            已保存 {artifacts.length}{' '}
                            份成果回执，可在对应工作详情中查看。
                          </p>
                          <details className="text-xs text-muted-foreground">
                            <summary className="min-h-10 cursor-pointer py-2">
                              查看成果标识
                            </summary>
                            <ul className="break-all font-mono">
                              {artifacts.map((id) => (
                                <li key={id}>{id}</li>
                              ))}
                            </ul>
                          </details>
                        </section>
                      )}
                      {goal.team ? (
                        <Link
                          className="inline-flex min-h-10 items-center rounded-lg border border-violet-200/80 bg-violet-50/60 px-3.5 py-1.5 text-sm font-medium text-violet-700 transition-colors hover:bg-violet-100/70 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-300"
                          to={`/bot-groups/${goal.team.group_id}`}
                        >
                          打开团队对话 →
                        </Link>
                      ) : (
                        goal.session_id &&
                        groups[goal.workspace_jid] && (
                          <Link
                            data-guide-anchor={
                              !terminal &&
                              (goal.status === 'waiting_for_approval' ||
                                goal.status === 'waiting_for_input' ||
                                Boolean(activeRun))
                                ? undefined
                                : 'goals-open-session'
                            }
                            className="inline-flex min-h-10 items-center rounded-lg border border-blue-200/80 bg-blue-50/60 px-3.5 py-1.5 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-100/70 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300"
                            to={`/chat/${encodeURIComponent(groups[goal.workspace_jid].folder)}?agent=${encodeURIComponent(goal.session_id)}`}
                          >
                            查看工作与审批 →
                          </Link>
                        )
                      )}
                      <div className="space-y-2.5 rounded-xl border border-border bg-surface/55 p-4">
                        <h3 className="text-sm font-semibold text-foreground">
                          完成条件
                        </h3>
                        <ol className="list-inside list-decimal space-y-1.5 text-sm leading-6 text-foreground/90">
                          {goal.completion_criteria.map((criterion, index) => (
                            <li key={index}>
                              {criterion.startsWith('artifact_contains:')
                                ? '成果应包含：' +
                                  criterion.slice('artifact_contains:'.length)
                                : criterion}
                            </li>
                          ))}
                        </ol>
                        {!terminal && (
                          <p className="border-t border-border/70 pt-2.5 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                            <span className="font-medium text-foreground">
                              下一步：
                            </span>
                            {goal.next_action || '等待安排执行步骤'}
                          </p>
                        )}
                      </div>
                      {!terminal && (
                        <div
                          data-guide-anchor="goals-status-controls"
                          className="flex flex-wrap gap-2"
                        >
                          {[
                            'pending',
                            'running',
                            'waiting_for_approval',
                            'waiting_for_device',
                          ].includes(goal.status) ? (
                            <Button
                              variant="outline"
                              disabled={busy}
                              onClick={() => void changeStatus('paused')}
                            >
                              暂停
                            </Button>
                          ) : (
                            <Button
                              data-guide-anchor="goals-resume-button"
                              disabled={busy}
                              onClick={() => void changeStatus('pending')}
                            >
                              {goal.status === 'waiting_for_input' &&
                              detail.managed_execution
                                ? '继续下一轮'
                                : '继续'}
                            </Button>
                          )}
                          <Button
                            data-guide-anchor="goals-complete-button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setConfirm('completed')}
                          >
                            核对并完成
                          </Button>
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() => setConfirm('cancelled')}
                          >
                            取消委托
                          </Button>
                        </div>
                      )}
                      <h3 className="font-medium">执行步骤</h3>
                      {detail.tasks.map((task) => {
                        const budgetExhausted =
                          goal.budget_used_runs >= goal.budget_max_runs;
                        const taskClosed = ['completed', 'parsing'].includes(
                          task.status,
                        );
                        const stepDisabled =
                          busy ||
                          Boolean(terminal) ||
                          taskClosed ||
                          !['pending', 'running'].includes(goal.status) ||
                          Boolean(activeRun) ||
                          budgetExhausted;
                        let buttonLabel: ReactNode = '开始执行';
                        let stepHint = detail.managed_execution
                          ? `就绪 · 点击推进第 ${goal.budget_used_runs + 1} 轮（剩余 ${Math.max(0, goal.budget_max_runs - goal.budget_used_runs)} 轮预算）`
                          : `${scheduleLabels[task.schedule_type] ?? task.schedule_type} · ${taskLabels[task.status] ?? task.status}`;

                        if (activeRun) {
                          buttonLabel = (
                            <>
                              <Loader2 className="size-3.5 animate-spin" />
                              执行中…
                            </>
                          );
                          stepHint = `后台正在${executionLabels[activeRun.status] ?? '执行'}当前轮次，完成后可继续下一轮`;
                        } else if (goal.status === 'waiting_for_approval') {
                          buttonLabel = '待审批成果';
                          stepHint =
                            '请先点上方「去审批成果」批准本轮产出后，再推进下一轮';
                        } else if (goal.status === 'waiting_for_input') {
                          buttonLabel = detail.managed_execution
                            ? '请点上方继续'
                            : '待补充信息';
                          stepHint = detail.managed_execution
                            ? '本轮已结束，点击上方「继续下一轮」即可发起下一轮，或点「核对并完成」'
                            : '请先进入专属会话回复补充信息';
                        } else if (goal.status === 'waiting_for_device') {
                          buttonLabel = '待设备授权';
                          stepHint = '请先确认本地设备读取授权';
                        } else if (goal.status === 'paused') {
                          buttonLabel = '已暂停';
                          stepHint = '请先点上方「继续」恢复目标';
                        } else if (goal.status === 'failed') {
                          buttonLabel = '需先恢复';
                          stepHint = '上一轮失败，请查看最近执行后点「继续」';
                        } else if (budgetExhausted) {
                          buttonLabel = '预算已用完';
                          stepHint = `已达 ${goal.budget_max_runs} 轮预算上限`;
                        } else if (terminal) {
                          buttonLabel = '已结束';
                          stepHint = '目标已完结';
                        } else if (taskClosed) {
                          buttonLabel = taskLabels[task.status] ?? '不可执行';
                        }

                        return (
                          <div key={task.id} className="product-list-row">
                            <p className="break-words text-sm">
                              {detail.managed_execution
                                ? '推进目标的下一步'
                                : task.prompt.split('\n')[0].slice(0, 120)}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs text-muted-foreground">
                                {stepHint}
                              </span>
                              <Button
                                data-guide-anchor="goals-run-step"
                                size="sm"
                                disabled={stepDisabled}
                                title={stepHint}
                                onClick={() => void run(task)}
                              >
                                {buttonLabel}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                      {!terminal && (
                        <details>
                          <summary className="min-h-11 cursor-pointer py-3 text-xs text-muted-foreground">
                            高级步骤设置
                          </summary>
                          <form
                            className="flex flex-wrap gap-2"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const id = String(
                                new FormData(event.currentTarget).get('task'),
                              );
                              void mutate(() =>
                                api.post(`/api/goals/${goal.id}/tasks`, {
                                  task_id: id,
                                  expected_revision: goal.revision,
                                }),
                              );
                            }}
                          >
                            <select
                              aria-label="选择已有步骤"
                              name="task"
                              required
                              className={`${fieldClass} flex-1`}
                            >
                              <option value="">选择同工作区已暂停的任务</option>
                              {tasks
                                .filter(
                                  (task) =>
                                    task.chat_jid === goal.workspace_jid &&
                                    task.status === 'paused' &&
                                    task.execution_type !== 'script' &&
                                    !detail.tasks.some(
                                      (linked) => linked.id === task.id,
                                    ),
                                )
                                .map((task) => (
                                  <option key={task.id} value={task.id}>
                                    {task.prompt.slice(0, 60)}
                                  </option>
                                ))}
                            </select>
                            <Button
                              type="submit"
                              variant="outline"
                              disabled={busy}
                            >
                              关联步骤
                            </Button>
                          </form>
                        </details>
                      )}
                      <h3 className="font-medium">最近执行</h3>
                      {detail.executions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          暂无执行记录。
                        </p>
                      ) : (
                        detail.executions.slice(0, 5).map((execution) => (
                          <div
                            key={execution.id}
                            className="rounded-lg bg-muted/40 p-3 text-sm"
                          >
                            <p>
                              {executionLabels[execution.status] ??
                                execution.status}{' '}
                              ·{' '}
                              {execution.created_at
                                ? new Date(
                                    execution.created_at,
                                  ).toLocaleString()
                                : ''}
                            </p>
                            {(execution.result || execution.error) && (
                              <p className="mt-2 whitespace-pre-wrap break-words">
                                {execution.result
                                  ? execution.result.slice(0, 2000)
                                  : '执行说明已保存，可展开查看。'}
                              </p>
                            )}
                            {execution.error && (
                              <details className="mt-2 text-xs text-muted-foreground">
                                <summary className="min-h-11 cursor-pointer py-3">
                                  查看执行详情
                                </summary>
                                <p className="whitespace-pre-wrap break-words">
                                  {execution.error.slice(0, 2000)}
                                </p>
                              </details>
                            )}
                          </div>
                        ))
                      )}
                    </section>
                  </WorkDetailSurface>
                )}
            </div>
            <details className="work-connections">
              <summary>
                <span>资料、设备与例行任务</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  管理配对本地设备、GitHub 事件触发与成果转存长期记忆
                </span>
              </summary>
              <GithubRoutines
                key={userId}
                workspaces={Object.entries(groups)
                  .filter(([, group]) => group.execution_mode === 'host')
                  .map(([jid, group]) => ({ jid, name: group.name }))}
              />
              {userId && (
                <DeviceNodes
                  key={`devices:${userId}`}
                  ownerId={userId}
                  workspaces={Object.entries(groups)
                    .filter(
                      ([jid, group]) =>
                        jid.startsWith('web:') &&
                        group.execution_mode === 'host',
                    )
                    .map(([jid, group]) => ({ jid, name: group.name }))}
                />
              )}
              {userId && (
                <PersonalMemory
                  key={userId}
                  ownerId={userId}
                  workspaces={Object.entries(groups)
                    .filter(([jid]) => jid.startsWith('web:'))
                    .map(([jid, group]) => ({
                      jid,
                      name: group.name,
                    }))}
                  artifacts={
                    goal?.status === 'completed'
                      ? (detail?.evidence ?? []).flatMap((run) =>
                          run.evidence.map((item) => item.artifact_id),
                        )
                      : []
                  }
                />
              )}
            </details>
          </>
        )}
        <ConfirmDialog
          open={Boolean(confirm)}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            if (confirm) void changeStatus(confirm);
          }}
          title={confirm === 'completed' ? '确认委托已完成' : '取消这项委托'}
          message={
            confirm === 'completed'
              ? '请核对结果是否满足所有完成条件。确认后将停止该委托的后续执行。'
              : '将暂停后续执行并停止当前关联任务。'
          }
          confirmText={confirm === 'completed' ? '确认完成' : '取消委托'}
          confirmVariant={confirm === 'cancelled' ? 'danger' : 'primary'}
          loading={busy}
        />
      </div>
    </main>
  );
}

function WorkDetailSurface({
  open,
  onOpenChange,
  title,
  children,
  origin,
}: {
  origin: RefObject<HTMLElement | null>;
  open: boolean;
  onOpenChange: (value: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  const desktop = useMediaQuery('(min-width: 1101px)');
  if (desktop) return <div>{children}</div>;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex flex-col gap-0 overflow-hidden p-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          requestAnimationFrame(() => {
            const target = origin.current?.isConnected
              ? origin.current
              : document.querySelector<HTMLElement>(
                  'button[aria-label="刷新委托"]',
                );
            target?.focus({ preventScroll: true });
          });
        }}
      >
        <SheetHeader className="shrink-0 border-b border-border/70 px-6 py-4 pr-14">
          <SheetTitle>目标进展</SheetTitle>
          <SheetDescription className="mt-1">{title}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
