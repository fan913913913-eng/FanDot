import { appIconUrl, productAppName } from '../../utils/brand';
import { useQuickBot } from '../agents/QuickBotDialog';
import { BOT_FIRST_HOME_ENABLED } from '../../utils/bot-first';
import { api } from '../../api/client';
import { wsManager } from '../../api/ws';
import { useState, useMemo, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Plus,
  UserCog,
  Settings,
  Search,
  MessageCircle,
  MessageSquare,
  SquarePen,
  Bell,
  Target,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useChatStore } from '../../stores/chat';
import { useAuthStore } from '../../stores/auth';
import { useGroupsStore } from '../../stores/groups';
import { useClearWorkspace } from '../../hooks/useClearWorkspace';
import { ConfirmDialog } from '@/components/common';
import { EmojiAvatar } from '../common/EmojiAvatar';
import { BotIdentityAvatar } from '../common/BotIdentityAvatar';
import { profileIdentity } from '../common/bot-avatar/product-state';
import { useAgentProfilesStore } from '../../stores/agent-profiles';
import { AdvancedNavigation } from './AdvancedNavigation';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ChatGroupItem } from '../chat/ChatGroupItem';
import { DeleteWorkspaceDialog } from '../chat/DeleteWorkspaceDialog';
import { AgentWorkspaceGroup } from './AgentWorkspaceGroup';
import { CreateContainerDialog } from '../chat/CreateContainerDialog';
import { RenameDialog } from '../chat/RenameDialog';
import { SkeletonCardList } from '@/components/common/Skeletons';
import { cn } from '@/lib/utils';
import { productNavItems, productNavActive, workRailPath } from './nav-items';
import { OPEN_COMMAND_PALETTE_EVENT } from './QuickCommandPalette';
import { useGoalsAvailability } from '../../stores/goals';
import { compareByLastActivity } from '../../utils/group-utils';
import {
  getAgentNavigationTargets,
  getAgentProfileDisplayName,
  getPrimaryAgentWorkspaceRows,
  groupWorkspacesByAgent,
  isAgentSectionCollapsible,
  partitionAgentWorkspaceSections,
} from '../../utils/agent-product';
import { useDeleteWorkspace } from '../../hooks/useDeleteWorkspace';

interface UnifiedSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function UnifiedSidebar({
  collapsed,
  onToggleCollapse,
}: UnifiedSidebarProps) {
  const quickBot = useQuickBot();
  const location = useLocation();
  const navigate = useNavigate();

  const user = useAuthStore((s) => s.user);
  const appearance = useAuthStore((s) => s.appearance);
  const profiles = useAgentProfilesStore((s) => s.profiles);
  const chief = profiles.find(
    (p) =>
      p.owner_user_id === user?.id && p.is_default && p.status === 'active',
  );
  const goalsEnabled = useGoalsAvailability((s) => s.enabled);
  const userInitial = (user?.display_name ||
    user?.username ||
    '?')[0].toUpperCase();

  const navItems = useMemo(
    () => productNavItems(goalsEnabled, chief?.name),
    [goalsEnabled, chief?.name],
  );

  const search = '';
  const [secondary, setSecondary] = useState<{
    owner?: string;
    groups: { id: string; name: string }[];
    attention: number | null;
  }>({ groups: [], attention: null });
  useEffect(() => {
    let alive = true,
      generation = 0;
    const owner = user?.id;
    setSecondary({ owner, groups: [], attention: null });
    const load = async () => {
      const ticket = ++generation;
      const results = await Promise.allSettled([
        api.get<{ groups: { id: string; name: string }[] }>('/api/bot-groups'),
        api.get<{ attention: unknown[] }>('/api/team-overview'),
        api.get<{ items: unknown[] }>('/api/tasks/attention'),
      ]);
      if (
        !alive ||
        generation !== ticket ||
        useAuthStore.getState().user?.id !== owner
      )
        return;
      setSecondary({
        owner,
        groups:
          results[0].status === 'fulfilled' ? results[0].value.groups : [],
        attention: goalsEnabled
          ? results[1].status === 'fulfilled'
            ? results[1].value.attention.length
            : null
          : results[2].status === 'fulfilled'
            ? results[2].value.items.length
            : null,
      });
    };
    const stops = [
      'connected',
      'bot_group_update',
      'bot_group_access_revoked',
      'durable_session_update',
    ].map((event) => wsManager.on(event, () => void load()));
    const visible = () => {
      if (!document.hidden) void load();
    };
    const timer = window.setInterval(visible, 15000);
    window.addEventListener('online', visible);
    document.addEventListener('visibilitychange', visible);
    if (owner) void load();
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
      clearInterval(timer);
      window.removeEventListener('online', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [user?.id, goalsEnabled]);
  const [createOpen, setCreateOpen] = useState(false);
  const [renameState, setRenameState] = useState({
    open: false,
    jid: '',
    name: '',
  });
  const [sidebarDeleteTarget, setSidebarDeleteTarget] = useState<
    | {
        kind: 'session';
        id: string;
        name: string;
        groupJid: string;
        folder: string;
        linkedCount: number;
      }
    | { kind: 'group'; id: string; name: string }
    | { kind: 'dot'; id: string; name: string }
    | null
  >(null);
  const [sidebarDeleteLoading, setSidebarDeleteLoading] = useState(false);
  const {
    clearState,
    clearLoading,
    openClear,
    closeClear,
    handleClearConfirm,
  } = useClearWorkspace();

  // 窄 selector：整 store 订阅会让侧边栏跟着流式输出每帧重渲染。
  const groups = useChatStore((s) => s.groups);
  const currentGroup = useChatStore((s) => s.currentGroup);
  const selectGroup = useChatStore((s) => s.selectGroup);
  const loadGroups = useChatStore((s) => s.loadGroups);
  const deleteAgentAction = useChatStore((s) => s.deleteAgentAction);
  const deleteProfile = useAgentProfilesStore((s) => s.deleteProfile);
  const loadProfiles = useAgentProfilesStore((s) => s.loadProfiles);
  const agentsMap = useChatStore((s) => s.agents);
  const activeAgentTabMap = useChatStore((s) => s.activeAgentTab);
  const loading = useChatStore((s) => s.loading);
  const togglePin = useChatStore((s) => s.togglePin);
  const runnerStates = useGroupsStore((s) => s.runnerStates);
  const {
    deleteState,
    deleteLoading,
    openDelete,
    closeDelete,
    handleDeleteConfirm,
  } = useDeleteWorkspace({
    onDeleted: () => {
      const nextJid = useChatStore.getState().currentGroup;
      const nextFolder = nextJid
        ? useChatStore.getState().groups[nextJid]?.folder
        : null;
      navigate(nextFolder ? `/chat/${nextFolder}` : '/chat');
    },
  });

  useEffect(() => {
    void loadGroups();
  }, [user?.id, loadGroups]);

  const { allGroups, homeGroup } = useMemo(() => {
    const entries = Object.entries(groups).map(([jid, info]) => ({
      jid,
      ...info,
    }));
    entries.sort(compareByLastActivity);
    return {
      allGroups: entries,
      homeGroup: entries.find((entry) => entry.is_my_home) ?? null,
    };
  }, [groups]);

  const defaultAgentId = homeGroup?.agent_profile_id || '__default__';
  const agentSections = useMemo(() => {
    const prioritized = [...allGroups].sort((a, b) => {
      if (a.is_my_home) return -1;
      if (b.is_my_home) return 1;
      return Number(!!b.pinned_at) - Number(!!a.pinned_at);
    });
    return groupWorkspacesByAgent(prioritized, defaultAgentId);
  }, [allGroups, defaultAgentId]);
  const agentPartitions = useMemo(
    () => partitionAgentWorkspaceSections(agentSections),
    [agentSections],
  );

  const handleGroupSelect = (jid: string, folder: string) => {
    selectGroup(jid);
    navigate(`/chat/${folder}`);
  };
  const handleCreated = (jid: string, folder: string) => {
    selectGroup(jid);
    navigate(`/chat/${folder}`);
  };

  const sessionTargetGroup = useMemo(() => {
    if (currentGroup && groups[currentGroup]) {
      return { jid: currentGroup, ...groups[currentGroup] };
    }
    return homeGroup;
  }, [currentGroup, groups, homeGroup]);

  const targetSessions = useMemo(() => {
    if (!sessionTargetGroup) return [];
    const list = agentsMap[sessionTargetGroup.jid] ?? [];
    return list
      .filter(
        (a) => a.kind === 'conversation' && !a.name?.endsWith(' · 群委托'),
      )
      .slice()
      .sort((a, b) => {
        const aTs =
          a.last_active_at || a.latest_message?.timestamp || a.created_at;
        const bTs =
          b.last_active_at || b.latest_message?.timestamp || b.created_at;
        return new Date(bTs).getTime() - new Date(aTs).getTime();
      });
  }, [agentsMap, sessionTargetGroup]);

  const searchParams = new URLSearchParams(location.search);
  const activeSessionId = sessionTargetGroup
    ? (activeAgentTabMap[sessionTargetGroup.jid] ?? searchParams.get('agent'))
    : null;
  const isDraftNewSession =
    searchParams.get('new') === '1' && !activeSessionId;

  const isViewingTargetWorkspace =
    !!sessionTargetGroup &&
    location.pathname === `/chat/${sessionTargetGroup.folder}`;

  // A new session always starts with 米饭, so it never inherits whichever
  // specialist Dot the user happened to be reading.
  const newSessionTarget = homeGroup ?? sessionTargetGroup;
  const isViewingNewSessionTarget =
    !!newSessionTarget &&
    location.pathname === `/chat/${newSessionTarget.folder}`;
  const newSessionTargetName = newSessionTarget
    ? getAgentProfileDisplayName(
        newSessionTarget.is_my_home
          ? newSessionTarget.agent_profile_name || chief?.name
          : newSessionTarget.name,
      )
    : '';

  const handleQuickNewSession = () => {
    if (!newSessionTarget || !newSessionTarget.can_modify) return;
    selectGroup(newSessionTarget.jid);
    navigate(`/chat/${encodeURIComponent(newSessionTarget.folder)}?new=1`);
  };

  const handleLogoNewSession = () => {
    if (newSessionTarget && newSessionTarget.can_modify) {
      selectGroup(newSessionTarget.jid);
      navigate(`/chat/${encodeURIComponent(newSessionTarget.folder)}?new=1`);
      return;
    }
    navigate(BOT_FIRST_HOME_ENABLED ? '/bots?new=1' : '/chat?new=1');
  };

  const renderAgentSection = (section: (typeof agentSections)[number]) => {
    const { directGroup, workspaces } = getAgentNavigationTargets(section);
    return (
      <AgentWorkspaceGroup
        key={section.id}
        agentId={section.id}
        avatar={
          directGroup?.agent_profile_id ? (
            <BotIdentityAvatar
              bot={{
                profile_id: directGroup.agent_profile_id,
                name: section.name,
                avatar_emoji: directGroup.agent_profile_avatar_emoji,
                avatar_color: directGroup.agent_profile_avatar_color,
                avatar_shape: directGroup.agent_profile_avatar_shape,
                avatar_url: directGroup.agent_profile_avatar_url,
              }}
              size="xs"
            />
          ) : undefined
        }
        name={section.name}
        collapsible={isAgentSectionCollapsible(section)}
        workspaceCount={workspaces.length}
        workspaceNames={workspaces.map((workspace) => workspace.name)}
        runningCount={
          section.items.filter((item) => runnerStates[item.jid] === 'running')
            .length
        }
        isDirectActive={
          !!directGroup?.is_my_home && directGroup.jid === currentGroup
        }
        containsActiveWorkspace={section.items.some(
          (item) => item.jid === currentGroup,
        )}
        onSelect={() => {
          if (directGroup) {
            handleGroupSelect(directGroup.jid, directGroup.folder);
          }
        }}
        onRebuild={
          directGroup?.is_my_home && directGroup.can_modify
            ? () => openClear(directGroup.jid, section.name)
            : undefined
        }
      >
        {workspaces.map((g) => (
          <ChatGroupItem
            key={g.jid}
            jid={g.jid}
            name={g.name}
            folder={g.folder}
            lastMessage={g.lastMessage}
            isActive={currentGroup === g.jid}
            isHome={false}
            isPinned={!!g.pinned_at}
            isRunning={runnerStates[g.jid] === 'running'}
            canModify={g.can_modify}
            onSelect={handleGroupSelect}
            onRename={(jid, name) => setRenameState({ open: true, jid, name })}
            onClearHistory={openClear}
            onDelete={openDelete}
            onTogglePin={(jid) => togglePin(jid)}
          />
        ))}
      </AgentWorkspaceGroup>
    );
  };

  const renderPrimaryAgentWorkspaces = (
    section: (typeof agentSections)[number],
  ) => {
    const workspaces = getPrimaryAgentWorkspaceRows(section);
    return (
      <div data-hc-primary-agent-workspaces={section.id}>
        {workspaces.map((g) => (
          <ChatGroupItem
            key={g.jid}
            jid={g.jid}
            name={g.name}
            folder={g.folder}
            lastMessage={g.lastMessage}
            isActive={currentGroup === g.jid}
            isHome={!!g.is_my_home}
            isPinned={!!g.pinned_at}
            isRunning={runnerStates[g.jid] === 'running'}
            canModify={g.can_modify}
            onSelect={handleGroupSelect}
            onRename={(jid, name) => setRenameState({ open: true, jid, name })}
            onClearHistory={openClear}
            onDelete={openDelete}
            onTogglePin={(jid) => togglePin(jid)}
          />
        ))}
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="h-full flex flex-shrink-0">
        <nav
          data-primary-rail
          aria-label="桌面导航"
          className={cn(
            'product-sidebar-nav h-full flex-shrink-0',
            collapsed && 'is-rail',
          )}
        >
          <div className="product-brand">
            <button
              type="button"
              onClick={handleLogoNewSession}
              title="回到主页并新建会话"
              aria-label="回到主页并新建会话"
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg py-1 text-left transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <img src={appIconUrl} alt="" />
              <span className="min-w-0 flex-1 truncate">
                {productAppName(appearance?.appName)}
              </span>
            </button>
            {!collapsed && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() =>
                      !window.matchMedia('(min-width: 1101px)').matches &&
                      quickBot
                        ? quickBot.browse()
                        : onToggleCollapse()
                    }
                    className="product-icon-action -mr-1 !h-9 !w-9"
                    aria-label="收起侧栏"
                    aria-expanded
                  >
                    <PanelLeftClose size={18} />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">收起侧栏 (Ctrl+B)</TooltipContent>
              </Tooltip>
            )}
          </div>
          {collapsed && (
            <div className="mb-1 flex flex-col items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-guide-anchor="sidebar-expand"
                    onClick={() =>
                      !window.matchMedia('(min-width: 1101px)').matches &&
                      quickBot
                        ? quickBot.browse()
                        : onToggleCollapse()
                    }
                    className="product-nav-link border border-border bg-background text-foreground hover:bg-surface-hover"
                    aria-label="展开侧栏"
                    aria-expanded={false}
                  >
                    <PanelLeftOpen />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">展开侧栏 (Ctrl+B)</TooltipContent>
              </Tooltip>
              {newSessionTarget?.can_modify && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleQuickNewSession}
                      aria-label="新会话"
                      className={cn(
                        'product-nav-link',
                        isViewingNewSessionTarget &&
                          isDraftNewSession &&
                          'bg-brand-50 text-primary',
                      )}
                    >
                      <SquarePen className="text-primary" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">新会话</TooltipContent>
                </Tooltip>
              )}
            </div>
          )}
          {!collapsed && (
            <div className="conversation-search">
              <button
                type="button"
                aria-label="快速跳转与搜索 (Ctrl+K)"
                title="快速跳转页面、搜索 Dot 或执行命令 (⌘K / Ctrl+K)"
                onClick={() =>
                  window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT))
                }
                className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-left text-xs text-muted-foreground shadow-card transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Search size={14} className="shrink-0" />
                <span className="truncate">快速跳转 / 搜索…</span>
                <kbd className="ml-auto shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ⌘K
                </kbd>
              </button>
              <button
                data-guide-anchor="sidebar-new-dot"
                aria-label="新建 Dot"
                title="新建 Dot 或群聊"
                onClick={quickBot?.show}
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-card transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Plus size={16} />
              </button>
            </div>
          )}
          {!collapsed && newSessionTarget?.can_modify && (
            <button
              type="button"
              onClick={handleQuickNewSession}
              aria-current={
                isViewingNewSessionTarget && isDraftNewSession
                  ? 'page'
                  : undefined
              }
              title={`在「${newSessionTargetName}」中开启一段全新上下文会话`}
              className={cn(
                'mb-1 flex min-h-10 w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                isViewingNewSessionTarget && isDraftNewSession
                  ? 'border-primary/40 bg-brand-50 text-primary'
                  : 'border-border bg-background text-foreground hover:bg-surface-hover',
              )}
            >
              <SquarePen size={16} className="shrink-0 text-primary" />
              <span className="truncate">新会话</span>
              <span className="ml-auto max-w-[96px] truncate text-[11px] font-normal text-muted-foreground">
                {newSessionTargetName}
              </span>
            </button>
          )}
          {navItems
            .filter((item) =>
              collapsed
                ? item.section !== 'WORK' && item.path !== '/chat'
                : !BOT_FIRST_HOME_ENABLED && item.path === '/chat',
            )
            .map(({ path, icon: Icon, label, section }) => {
              const active =
                productNavActive(path, location.pathname, location.search) ||
                (path === '/bots' &&
                  !!chief &&
                  new URLSearchParams(location.search).get('bot') === chief.id);
              return (
                <div key={path} className="w-full">
                  {section && <p className="product-nav-section">{section}</p>}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <NavLink
                        to={path}
                        aria-current={active ? 'page' : false}
                        aria-label={label}
                        className="product-nav-link"
                      >
                        {path === '/bots' && chief ? (
                          <BotIdentityAvatar
                            bot={profileIdentity(chief)}
                            size="sm"
                          />
                        ) : (
                          <Icon />
                        )}
                        <span className="nav-label">{label}</span>
                      </NavLink>
                    </TooltipTrigger>
                    <TooltipContent side="right">{label}</TooltipContent>
                  </Tooltip>
                </div>
              );
            })}
          {!collapsed && (
            <div className="conversation-rail-list">
              {sessionTargetGroup && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="product-nav-section !mt-2 !mb-1 block">
                      当前会话
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/chat/${encodeURIComponent(sessionTargetGroup.folder)}?sessions=1`,
                        )
                      }
                      className="mr-1 mt-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      全部 ({targetSessions.length + 1})
                    </button>
                  </div>
                  <button
                    type="button"
                    data-guide-anchor={
                      !targetSessions.slice(0, 2).some((s) => s.id === activeSessionId)
                        ? 'sidebar-return-chat'
                        : undefined
                    }
                    aria-current={
                      isViewingTargetWorkspace &&
                      !activeSessionId &&
                      !isDraftNewSession
                        ? 'page'
                        : undefined
                    }
                    className="product-nav-link !min-h-8 !py-1.5"
                    onClick={() => {
                      selectGroup(sessionTargetGroup.jid);
                      navigate(
                        `/chat/${encodeURIComponent(sessionTargetGroup.folder)}`,
                      );
                    }}
                  >
                    <MessageSquare />
                    <span className="min-w-0 flex-1 truncate text-left">
                      {sessionTargetGroup.is_my_home
                        ? '主对话'
                        : `${sessionTargetGroup.name} · 主对话`}
                    </span>
                  </button>
                  {targetSessions.slice(0, 2).map((session) => (
                    <div
                      key={session.id}
                      className="group/row flex items-center gap-0.5"
                    >
                      <button
                        type="button"
                        data-guide-anchor={
                          activeSessionId === session.id
                            ? 'sidebar-return-chat'
                            : undefined
                        }
                        aria-current={
                          isViewingTargetWorkspace &&
                          activeSessionId === session.id
                            ? 'page'
                            : undefined
                        }
                        className="product-nav-link min-w-0 flex-1 !min-h-8 !py-1.5"
                        onClick={() => {
                          selectGroup(sessionTargetGroup.jid);
                          navigate(
                            `/chat/${encodeURIComponent(sessionTargetGroup.folder)}?agent=${encodeURIComponent(session.id)}`,
                          );
                        }}
                      >
                        <MessageCircle />
                        <span className="min-w-0 flex-1 truncate text-left">
                          {session.name}
                        </span>
                      </button>
                      {sessionTargetGroup.can_modify && (
                        <button
                          type="button"
                          aria-label={`删除会话 ${session.name}`}
                          title={`删除会话「${session.name}」`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSidebarDeleteTarget({
                              kind: 'session',
                              id: session.id,
                              name: session.name,
                              groupJid: sessionTargetGroup.jid,
                              folder: sessionTargetGroup.folder,
                              linkedCount:
                                session.linked_im_groups?.length ?? 0,
                            });
                          }}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </>
              )}
              <NavLink
                to="/bots?view=team"
                aria-label="我的 Dot"
                className="product-nav-section !mt-3 !mb-1 block"
              >
                我的 DOT
              </NavLink>
              {profiles
                .filter(
                  (profile) =>
                    profile.owner_user_id === user?.id &&
                    profile.status === 'active',
                )
                .map((profile) => {
                  const displayName = getAgentProfileDisplayName(profile.name);
                  return (
                    <div
                      key={profile.id}
                      className="group/row flex items-center gap-0.5"
                    >
                      <Link
                        className="product-nav-link min-w-0 flex-1 !min-h-8 !py-1.5"
                        to={'/bots?profile=' + encodeURIComponent(profile.id)}
                        aria-current={
                          new URLSearchParams(location.search).get('bot') ===
                          profile.id
                            ? 'page'
                            : undefined
                        }
                      >
                        <BotIdentityAvatar
                          bot={profileIdentity(profile)}
                          size="sm"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {displayName}
                        </span>
                      </Link>
                      {!profile.is_default && (
                        <button
                          type="button"
                          aria-label={`删除 Dot ${displayName}`}
                          title={`删除「${displayName}」`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSidebarDeleteTarget({
                              kind: 'dot',
                              id: profile.id,
                              name: displayName,
                            });
                          }}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              <div className="flex items-center justify-between">
                <NavLink
                  to="/bot-groups"
                  aria-label="群聊"
                  className="product-nav-section !mt-3 !mb-1 block"
                >
                  团队群聊
                </NavLink>
                <button
                  type="button"
                  data-guide-anchor="sidebar-new-group"
                  aria-label="新建群聊"
                  title="新建多 Dot 协作群聊"
                  onClick={() => quickBot?.createGroup()}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <Plus size={16} />
                </button>
              </div>
              {secondary.owner === user?.id &&
                secondary.groups
                  .filter((group) =>
                    group.name.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((group) => (
                    <div
                      key={group.id}
                      className="group/row flex items-center gap-0.5"
                    >
                      <NavLink
                        className="product-nav-link min-w-0 flex-1 !min-h-8 !py-1.5"
                        to={'/bot-groups/' + group.id}
                      >
                        <MessageCircle className="text-violet-600 dark:text-violet-400" />
                        <span className="min-w-0 flex-1 truncate">
                          {group.name}
                        </span>
                      </NavLink>
                      <button
                        type="button"
                        aria-label={`删除群聊 ${group.name}`}
                        title={`删除群聊「${group.name}」`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSidebarDeleteTarget({
                            kind: 'group',
                            id: group.id,
                            name: group.name,
                          });
                        }}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              <details className="rail-workspaces">
                <summary>项目工作区 · 每个项目一个独立目录</summary>
                <div className="mx-2 mb-2 space-y-1 rounded-lg bg-muted/40 px-2.5 py-2 text-[11px] leading-4 text-muted-foreground">
                  <p className="font-medium text-foreground">
                    什么时候需要它？
                  </p>
                  <p>
                    要长期跟进一个项目时，给它单独开一个目录：文件、记忆和聊天记录都只属于这个项目。
                  </p>
                  <p>只是换个话题聊聊，直接点上方「新会话」就行，不用新建。</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="product-nav-link"
                >
                  <Plus size={16} /> 新建一个项目目录
                </button>
                <p className="px-2 pt-2 pb-1 text-[11px] font-medium text-muted-foreground">
                  已有的工作区
                </p>
                {loading && !allGroups.length ? (
                  <SkeletonCardList count={2} compact />
                ) : (
                  <>
                    {agentPartitions.primary &&
                      renderPrimaryAgentWorkspaces(agentPartitions.primary)}
                    {agentPartitions.custom.map(renderAgentSection)}
                  </>
                )}
              </details>
            </div>
          )}

          {/* Expanded rail already gives the remaining height to its list. */}
          {collapsed && <div className="flex-1" aria-hidden="true" />}

          <Link
            to={workRailPath(goalsEnabled, 'work')}
            data-guide-anchor="nav-work"
            className="product-nav-link"
            aria-label="我的工作"
            aria-current={
              productNavActive(
                workRailPath(goalsEnabled, 'work'),
                location.pathname,
                location.search,
              )
                ? 'page'
                : undefined
            }
          >
            <Target className="text-blue-600 dark:text-blue-400" />
            <span className="nav-label">我的工作</span>
          </Link>
          <Link
            to={workRailPath(goalsEnabled, 'attention')}
            className="product-nav-link"
            aria-label="需要你处理"
            aria-current={
              productNavActive(
                workRailPath(goalsEnabled, 'attention'),
                location.pathname,
                location.search,
              )
                ? 'page'
                : undefined
            }
          >
            <Bell className="text-amber-600 dark:text-amber-400" />
            <span className="nav-label">需要你处理</span>
            {secondary.owner === user?.id &&
              secondary.attention !== null &&
              secondary.attention > 0 && (
                <span className="attention-count">{secondary.attention}</span>
              )}
          </Link>
          <AdvancedNavigation />
          <NavLink
            to="/settings"
            className="product-nav-link"
            aria-label="设置"
          >
            <Settings />
            <span className="nav-label">设置</span>
          </NavLink>

          {/* User avatar popover */}
          <Popover>
            <PopoverTrigger asChild>
              <button aria-label="账号菜单" className="product-nav-link">
                <EmojiAvatar
                  imageUrl={user?.avatar_url}
                  emoji={user?.avatar_emoji}
                  color={user?.avatar_color}
                  fallbackChar={userInitial}
                  size="md"
                  className="w-8 h-8"
                />
                <span className="nav-label truncate">
                  {user?.display_name || user?.username}
                </span>
              </button>
            </PopoverTrigger>
            <PopoverContent side="right" align="end" className="w-44 p-1">
              <div className="px-3 py-2 text-xs font-medium text-muted-foreground truncate border-b border-border mb-1">
                {user?.display_name || user?.username}
              </div>
              <button
                onClick={() => navigate('/settings?tab=profile')}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-accent text-foreground cursor-pointer"
              >
                <UserCog className="w-4 h-4" /> 个人设置
              </button>
              <button
                onClick={async () => {
                  await useAuthStore.getState().logout();
                  navigate('/login');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-destructive/10 text-destructive cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> 退出登录
              </button>
            </PopoverContent>
          </Popover>
        </nav>
      </div>

      <CreateContainerDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleCreated}
      />
      <RenameDialog
        open={renameState.open}
        jid={renameState.jid}
        currentName={renameState.name}
        onClose={() => setRenameState({ open: false, jid: '', name: '' })}
      />
      <ConfirmDialog
        open={clearState.open}
        onClose={closeClear}
        onConfirm={handleClearConfirm}
        title="重建工作区"
        message={`确认重建「${clearState.name}」？会永久删除全部聊天记录、上下文、所有子对话及其消息、工作目录文件，以及该工作区的全部 Memory（含版本历史、遗忘记录和 FanDot 称呼偏好）；Home 还会重置首次唤醒状态。关联定时任务会停止并移入回收站，运行历史与持久化目录 (data/extra/) 保留。不可撤销。`}
        confirmText="确认重建"
        confirmVariant="danger"
        loading={clearLoading}
      />
      <DeleteWorkspaceDialog
        state={deleteState}
        onClose={closeDelete}
        onConfirm={handleDeleteConfirm}
        loading={deleteLoading}
      />
      <ConfirmDialog
        open={sidebarDeleteTarget !== null}
        onClose={() => {
          if (!sidebarDeleteLoading) setSidebarDeleteTarget(null);
        }}
        onConfirm={async () => {
          if (!sidebarDeleteTarget || sidebarDeleteLoading) return;
          setSidebarDeleteLoading(true);
          try {
            const homeFallback = (() => {
              const homeEntry = Object.values(groups).find((g) => g.is_home);
              return homeEntry?.folder
                ? `/chat/${encodeURIComponent(homeEntry.folder)}?new=1`
                : '/bots?new=1';
            })();
            if (sidebarDeleteTarget.kind === 'session') {
              if (sidebarDeleteTarget.linkedCount > 0) {
                toast.error('请先解绑该会话关联的消息渠道后再删除');
                return;
              }
              const ok = await deleteAgentAction(
                sidebarDeleteTarget.groupJid,
                sidebarDeleteTarget.id,
              );
              if (!ok) {
                toast.error(useChatStore.getState().error || '删除会话失败');
                return;
              }
              toast.success(`已删除会话「${sidebarDeleteTarget.name}」`);
              if (activeSessionId === sidebarDeleteTarget.id) {
                navigate(
                  `/chat/${encodeURIComponent(sidebarDeleteTarget.folder)}?new=1`,
                );
              }
            } else if (sidebarDeleteTarget.kind === 'group') {
              await api.delete(
                `/api/bot-groups/${encodeURIComponent(sidebarDeleteTarget.id)}`,
              );
              setSecondary((prev) => ({
                ...prev,
                groups: prev.groups.filter(
                  (g) => g.id !== sidebarDeleteTarget.id,
                ),
              }));
              toast.success(`已删除群聊「${sidebarDeleteTarget.name}」`);
              if (
                location.pathname === `/bot-groups/${sidebarDeleteTarget.id}`
              ) {
                navigate(homeFallback);
              }
            } else if (sidebarDeleteTarget.kind === 'dot') {
              const ownedWorkspaces = Object.entries(groups).filter(
                ([, g]) =>
                  g.agent_profile_id === sidebarDeleteTarget.id && !g.is_home,
              );
              for (const [jid] of ownedWorkspaces) {
                await api.delete(`/api/groups/${encodeURIComponent(jid)}`);
              }
              await deleteProfile(sidebarDeleteTarget.id);
              await Promise.allSettled([
                loadGroups(),
                loadProfiles(),
                useGroupsStore.getState().loadGroups(),
              ]);
              toast.success(`已删除「${sidebarDeleteTarget.name}」`);
              const params = new URLSearchParams(location.search);
              const viewingDeletedDot =
                params.get('bot') === sidebarDeleteTarget.id ||
                params.get('profile') === sidebarDeleteTarget.id ||
                ownedWorkspaces.some(
                  ([, g]) =>
                    location.pathname === `/chat/${encodeURIComponent(g.folder)}`,
                );
              if (viewingDeletedDot) {
                navigate(homeFallback);
              }
            }
            setSidebarDeleteTarget(null);
          } catch (err) {
            const msg =
              err && typeof err === 'object' && 'message' in err
                ? String((err as { message?: unknown }).message)
                : '删除失败，请稍后重试';
            toast.error(msg);
          } finally {
            setSidebarDeleteLoading(false);
          }
        }}
        title={
          sidebarDeleteTarget?.kind === 'session'
            ? '删除会话'
            : sidebarDeleteTarget?.kind === 'group'
              ? '删除群聊'
              : '删除 Dot'
        }
        message={
          sidebarDeleteTarget?.kind === 'session'
            ? `确认删除会话「${sidebarDeleteTarget.name}」？该会话的聊天记录将被永久删除，不可撤销。`
            : sidebarDeleteTarget?.kind === 'group'
              ? `确认删除群聊「${sidebarDeleteTarget.name}」？群聊消息、成员配置与讨论记录将被永久删除，不可撤销。`
              : `确认删除 Dot「${sidebarDeleteTarget?.name ?? ''}」？将同时删除其专属对话工作区与记录，不可撤销。`
        }
        confirmText="确认删除"
        confirmVariant="danger"
        loading={sidebarDeleteLoading}
      />
    </TooltipProvider>
  );
}
