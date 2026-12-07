import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Brain,
  CalendarClock,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
  Target,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useChatStore } from '../../stores/chat';
import { useGoalsAvailability } from '../../stores/goals';
import { useTheme } from '../../hooks/useTheme';
import { useQuickBot } from '../agents/QuickBotDialog';
import { cn } from '@/lib/utils';

export const OPEN_COMMAND_PALETTE_EVENT = 'fandot:open-command-palette';

interface CommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string;
  shortcut?: string;
  icon: typeof Search;
  run: () => void;
}

export function QuickCommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const navigate = useNavigate();
  const quickBot = useQuickBot();
  const goalsEnabled = useGoalsAvailability((s) => s.enabled);
  const { resolvedTheme, setTheme } = useTheme();
  const groups = useChatStore((s) => s.groups);
  const currentGroup = useChatStore((s) => s.currentGroup);
  const selectGroup = useChatStore((s) => s.selectGroup);

  const homeGroup = useMemo(() => {
    const entries = Object.entries(groups);
    if (currentGroup && groups[currentGroup]) {
      return { jid: currentGroup, ...groups[currentGroup] };
    }
    const found =
      entries.find(([, g]) => g.is_my_home) ??
      entries.find(([, g]) => g.is_home) ??
      entries[0];
    return found ? { jid: found[0], ...found[1] } : null;
  }, [groups, currentGroup]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !event.shiftKey &&
        !event.altKey
      ) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onCustomOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];
    if (homeGroup) {
      list.push({
        id: 'go-chat',
        label: '回到当前对话',
        description: `进入 ${homeGroup.name || '主工作区'} 会话`,
        keywords: 'chat 对话 聊天 主会话',
        shortcut: 'G C',
        icon: MessageSquare,
        run: () => {
          selectGroup(homeGroup.jid);
          navigate(`/chat/${encodeURIComponent(homeGroup.folder)}`);
        },
      });
      if (homeGroup.can_modify) {
        list.push({
          id: 'new-session',
          label: '新建独立会话',
          description: '在当前工作区开启一段新上下文（保留记忆与文件）',
          keywords: 'new session 新会话 新建对话',
          shortcut: 'N',
          icon: SquarePen,
          run: () => {
            selectGroup(homeGroup.jid);
            navigate(`/chat/${encodeURIComponent(homeGroup.folder)}?new=1`);
          },
        });
      }
    }
    if (goalsEnabled) {
      list.push({
        id: 'go-goals',
        label: '我的工作 · 长期目标委托',
        description: '查看与推进长期目标、待审批成果与执行预算',
        keywords: 'goals work 我的工作 委托 目标 审批',
        shortcut: 'G W',
        icon: Target,
        run: () => navigate('/goals'),
      });
    }
    list.push(
      {
        id: 'go-tasks',
        label: '计划与例行',
        description: '管理定时任务与跟进提醒',
        keywords: 'tasks schedule 计划 例行 定时 任务',
        shortcut: 'G R',
        icon: CalendarClock,
        run: () => navigate('/tasks'),
      },
      {
        id: 'go-groups',
        label: '团队群聊',
        description: '多 Dot 分工评审与协作群聊',
        keywords: 'bot groups team 团队 群聊 多dot',
        shortcut: 'G T',
        icon: Users,
        run: () => navigate('/bot-groups'),
      },
      {
        id: 'go-memory',
        label: '长期记忆',
        description: '查看与核对工作区长期规则与记忆版本',
        keywords: 'memory 记忆 规则 版本',
        shortcut: 'G M',
        icon: Brain,
        run: () => navigate('/memory'),
      },
      {
        id: 'go-capabilities',
        label: '能力与工具（技能 / MCP）',
        description: '管理已安装技能、插件与外部 MCP 服务',
        keywords: 'skills mcp plugins 技能 插件 工具 能力',
        icon: Wrench,
        run: () => navigate('/capabilities'),
      },
      {
        id: 'browse-dots',
        label: '浏览全部 Dot 与对话',
        description: '快速检索所有 Dot 角色与工作区会话',
        keywords: 'dot bots search 浏览 搜索',
        icon: Sparkles,
        run: () => quickBot?.browse(),
      },
      {
        id: 'go-settings',
        label: '系统与模型设置',
        description: '配置模型服务、渠道与外观偏好',
        keywords: 'settings model 设置 模型 外观',
        icon: Settings,
        run: () => navigate('/settings'),
      },
      {
        id: 'toggle-theme',
        label: resolvedTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式',
        description: '立即切换界面日间/暗灰配色',
        keywords: 'theme dark light 主题 浅色 深色 暗色',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        run: () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'),
      },
    );
    return list;
  }, [
    homeGroup,
    goalsEnabled,
    resolvedTheme,
    navigate,
    selectGroup,
    quickBot,
    setTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const execute = (item: CommandItem | undefined) => {
    if (!item) return;
    setOpen(false);
    item.run();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-w-lg gap-0 overflow-hidden p-0"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>快速命令与跳转</DialogTitle>
          <DialogDescription>输入关键词以快速跳转页面或执行常用操作</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length ? (prev + 1) % filtered.length : 0,
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length
                    ? (prev - 1 + filtered.length) % filtered.length
                    : 0,
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[selectedIndex]);
              }
            }}
            placeholder="搜索页面、工作台或快捷操作…"
            aria-label="搜索快捷命令"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>
        <div className="max-h-[340px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              未找到匹配的快捷操作
            </p>
          ) : (
            <ul role="listbox" aria-label="快捷操作列表" className="space-y-0.5">
              {filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <li key={item.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => execute(item)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                        active
                          ? 'bg-brand-50 text-primary'
                          : 'text-foreground hover:bg-surface',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          active
                            ? 'border-primary/30 bg-card text-primary'
                            : 'border-border bg-surface text-muted-foreground',
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {item.label}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.description}
                        </span>
                      </span>
                      {item.shortcut && (
                        <kbd className="hidden shrink-0 rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                          {item.shortcut}
                        </kbd>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-border bg-surface/60 px-4 py-2 text-[11px] text-muted-foreground">
          <span>↑↓ 选择 · Enter 确认</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
