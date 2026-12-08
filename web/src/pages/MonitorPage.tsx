import { useEffect, useState } from 'react';
import { useMonitorStore } from '../stores/monitor';
import { ContainerStatus } from '../components/monitor/ContainerStatus';
import { QueueStatus } from '../components/monitor/QueueStatus';
import { SystemInfo } from '../components/monitor/SystemInfo';
import { GroupStatusCard } from '../components/monitor/GroupStatusCard';
import {
  ProviderSwitcher,
  type SimpleProvider,
} from '../components/monitor/ProviderSwitcher';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { SkeletonStatCards } from '@/components/common/Skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/api/client';

export function MonitorPage() {
  const { status, loading, loadStatus } = useMonitorStore();
  const [providers, setProviders] = useState<SimpleProvider[]>([]);
  const [claudeStatus, setClaudeStatus] = useState<string | null>(null);

  useEffect(() => {
    loadStatus();

    const interval = setInterval(() => {
      loadStatus();
    }, 10000);

    return () => clearInterval(interval);
  }, [loadStatus]);

  useEffect(() => {
    let cancelled = false;
    const loadClaudeStatus = async () => {
      try {
        const response = await fetch(
          'https://status.claude.com/api/v2/status.json',
        );
        if (!response.ok) return;
        const data = (await response.json()) as {
          status?: { indicator?: string; description?: string };
        };
        if (!cancelled) {
          setClaudeStatus(
            data.status?.description || data.status?.indicator || null,
          );
        }
      } catch {
        if (!cancelled) setClaudeStatus(null);
      }
    };
    void loadClaudeStatus();
    const timer = window.setInterval(loadClaudeStatus, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // Fetch providers once for all ProviderSwitcher instances
  useEffect(() => {
    api
      .get<{
        providers: Array<{ id: string; name: string; enabled: boolean }>;
      }>('/api/config/claude/providers')
      .then((data) =>
        setProviders(
          data.providers
            .filter((p) => p.enabled)
            .map(({ id, name }) => ({ id, name })),
        ),
      )
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-full bg-background p-4 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <PageHeader
          title="系统监控"
          subtitle="实时监控系统状态（10秒自动刷新）"
          className="mb-6"
          actions={
            <Button variant="outline" onClick={loadStatus} disabled={loading}>
              <RefreshCw
                className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`}
              />
              刷新
            </Button>
          }
        />

        {loading && !status && <SkeletonStatCards />}

        {status && (
          <div className="space-y-6">
            <Card>
              <CardContent className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Anthropic 服务状态
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {claudeStatus ||
                      '暂时无法读取外部状态，请打开官方状态页确认。'}
                  </p>
                </div>
                <a
                  href="https://status.claude.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:bg-muted"
                >
                  官方状态页
                  <ExternalLink className="size-3.5" />
                </a>
              </CardContent>
            </Card>

            {/* 统计卡片 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <ContainerStatus status={status} />
              <QueueStatus status={status} />
              <SystemInfo status={status} />
            </div>

            {/* 群组详情 */}
            {status.groups && status.groups.length > 0 && (
              <Card>
                <CardContent>
                  <h2 className="text-lg font-semibold text-foreground mb-4">
                    群组状态
                  </h2>

                  {/* 移动端：卡片列表 */}
                  <div className="lg:hidden space-y-3">
                    {status.groups.map((group) => (
                      <GroupStatusCard
                        key={group.jid}
                        group={group}
                        providers={providers}
                      />
                    ))}
                  </div>

                  {/* 桌面端：表格 */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                      <thead>
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            群组
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            账号
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            队列
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            运行状态
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            进程标识
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                            Provider
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {status.groups.map((group) => (
                          <tr key={group.jid} className="hover:bg-muted/50">
                            <td className="px-4 py-3 text-sm font-medium text-foreground">
                              {group.jid}
                            </td>
                            <td className="px-4 py-3 text-sm text-muted-foreground">
                              {group.ownerUsername || '-'}
                            </td>
                            <td className="px-4 py-3 text-sm text-muted-foreground">
                              {group.pendingTasks} 个任务 /{' '}
                              {group.pendingMessages ? '有新消息' : '无新消息'}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {group.active ? (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-success-bg text-success">
                                  运行中
                                </span>
                              ) : (
                                <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                                  空闲
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-sm text-muted-foreground font-mono text-xs">
                              {group.displayName || group.containerName || '-'}
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {group.active ? (
                                <ProviderSwitcher
                                  groupFolder={group.groupFolder}
                                  currentProviderId={group.selectedProviderId}
                                  currentProviderName={
                                    group.selectedProviderName
                                  }
                                  providers={providers}
                                />
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
