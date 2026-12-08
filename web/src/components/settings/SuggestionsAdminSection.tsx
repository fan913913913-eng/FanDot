import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Heart,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/auth';

type SuggestionCategory = 'ux' | 'feature' | 'bug' | 'general';
type SuggestionStatus = 'new' | 'read' | 'resolved';

interface SuggestionItem {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  category: SuggestionCategory;
  content: string;
  contact: string;
  status: SuggestionStatus;
  created_at: string;
}

const CATEGORY_LABELS: Record<SuggestionCategory, string> = {
  ux: '体验改进',
  feature: '想要的新功能',
  bug: '遇到的问题',
  general: '随便聊聊',
};

const STATUS_LABELS: Record<SuggestionStatus, string> = {
  new: '待查看',
  read: '已读',
  resolved: '已处理',
};

const STATUS_STYLES: Record<SuggestionStatus, string> = {
  new: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300',
  read: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300',
  resolved:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300',
};

export function SuggestionsAdminSection() {
  const currentUser = useAuthStore((s) => s.user);
  const [items, setItems] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | SuggestionStatus>('all');
  const [error, setError] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  const load = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ suggestions: SuggestionItem[] }>(
        '/api/suggestions',
      );
      setItems(res.suggestions ?? []);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : '加载用户建议失败，请稍后重试',
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    let unread = 0;
    let read = 0;
    let resolved = 0;
    for (const item of items) {
      if (item.status === 'new') unread += 1;
      else if (item.status === 'read') read += 1;
      else if (item.status === 'resolved') resolved += 1;
    }
    return { all: items.length, new: unread, read, resolved };
  }, [items]);

  const visibleItems = useMemo(
    () =>
      filter === 'all' ? items : items.filter((item) => item.status === filter),
    [filter, items],
  );

  const handleStatusChange = async (id: string, status: SuggestionStatus) => {
    setBusyId(id);
    try {
      await api.patch(`/api/suggestions/${encodeURIComponent(id)}`, { status });
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item)),
      );
      toast.success(`已标记为「${STATUS_LABELS[status]}」`);
    } catch {
      toast.error('更新状态失败，请稍后重试');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await api.delete(`/api/suggestions/${encodeURIComponent(id)}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast.success('已删除该条建议');
    } catch {
      toast.error('删除失败，请稍后重试');
    } finally {
      setBusyId(null);
    }
  };

  if (!isAdmin) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          仅管理员账户可查看用户提交的建议。
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `全部 (${counts.all})`],
              ['new', `待查看 (${counts.new})`],
              ['read', `已读 (${counts.read})`],
              ['resolved', `已处理 (${counts.resolved})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
                filter === key
                  ? 'border-primary/45 bg-brand-50 font-medium text-primary dark:bg-brand-950/60'
                  : 'border-border bg-background text-muted-foreground hover:bg-surface hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw
            className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          刷新
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-36 items-center justify-center rounded-xl border border-border bg-card">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : visibleItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-muted-foreground">
            <Heart className="size-6 text-muted-foreground/50" />
            <span>
              {filter === 'all'
                ? '还没有收到用户建议，用户在新会话页面提交后会显示在这里。'
                : '当前筛选下暂无建议。'}
            </span>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleItems.map((item) => {
            const createdText = new Date(item.created_at).toLocaleString(
              'zh-CN',
              {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              },
            );
            const busy = busyId === item.id;
            return (
              <Card key={item.id}>
                <CardContent className="space-y-3 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {item.display_name || item.username}
                      </span>
                      <span className="text-muted-foreground">
                        @{item.username}
                      </span>
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
                        {CATEGORY_LABELS[item.category] ?? item.category}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLES[item.status] ?? STATUS_STYLES.new}`}
                      >
                        {STATUS_LABELS[item.status] ?? item.status}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {createdText}
                    </span>
                  </div>

                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                    {item.content}
                  </p>

                  {item.contact && (
                    <div className="rounded-lg bg-surface/80 px-3 py-1.5 text-xs text-muted-foreground">
                      联系方式：
                      <span className="text-foreground">{item.contact}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-2.5">
                    {item.status !== 'read' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleStatusChange(item.id, 'read')}
                      >
                        <Eye className="mr-1 size-3.5" />
                        标为已读
                      </Button>
                    )}
                    {item.status !== 'resolved' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          void handleStatusChange(item.id, 'resolved')
                        }
                      >
                        <CheckCircle2 className="mr-1 size-3.5 text-emerald-600" />
                        标为已处理
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDelete(item.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="mr-1 size-3.5" />
                      删除
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
