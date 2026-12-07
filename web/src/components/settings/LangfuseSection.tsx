import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { SettingsCard as Section } from './SettingsCard';

type Settings = { configured: boolean; enabled: boolean; origin: string; sampleRate: number; active: boolean; restartRequired: boolean; exportCounts?: { exported: number; failed: number; dropped: number } | null };

export function LangfuseSection() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [publicKey, setPublicKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restart, setRestart] = useState(false);
  const [testResult, setTestResult] = useState('');
  useEffect(() => {
    let live = true;
    api.get<Settings>('/api/observability').then((value) => { if (live) { setSettings(value); setRestart(value.restartRequired); } }).catch(() => { if (live) setError('无法读取配置，请检查管理员权限。'); });
    return () => { live = false; };
  }, []);
  async function save() {
    if (!settings) return;
    if ((!settings.configured && (!publicKey || !secretKey)) || (!!publicKey !== !!secretKey)) {
      setError('请同时填写 Public Key 和 Secret Key。'); return;
    }
    setBusy(true); setError(''); setTestResult('');
    try {
      const result = await api.put<Settings>('/api/observability', {
        enabled: settings.enabled, origin: settings.origin, sampleRate: settings.sampleRate,
        ...(publicKey ? { publicKey, secretKey } : {}),
      });
      setSettings(result); setPublicKey(''); setSecretKey(''); setRestart(true);
      toast.success('配置已保存，重启服务后生效');
    } catch { setError('保存失败，请检查 HTTPS 地址与密钥。'); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm('移除已保存的 Langfuse 配置和密钥？重启服务后停止上报。')) return;
    setBusy(true); setError(''); setTestResult('');
    try {
      const result = await api.delete<Settings>('/api/observability');
      setSettings(result); setPublicKey(''); setSecretKey(''); setRestart(true);
      toast.success('配置已移除，重启服务后停止上报');
    } catch { setError('无法移除配置，请稍后重试。'); }
    finally { setBusy(false); }
  }
  async function testConnection() {
    setBusy(true); setTestResult('');
    try {
      const result = await api.post<{ result: string }>('/api/observability/test', {});
      setTestResult(result.result === 'authenticated' ? '项目认证成功。实际数据上报还需要启用并重启服务。' : result.result === 'unauthorized' ? '认证失败，请检查项目地址和两把密钥。' : '无法验证连接，请检查项目地址和网络。');
    } catch { setTestResult('无法验证连接，请确认已保存配置并检查网络。'); }
    finally { setBusy(false); }
  }
  if (!settings) {
    return (
      <Section icon={Gauge} tone="amber" title="Langfuse 导出配置">
        <p role={error ? 'alert' : undefined} className="text-sm text-muted-foreground">
          {error || '正在读取配置…'}
        </p>
      </Section>
    );
  }
  return (
    <div className="space-y-5">
      <Section
        icon={Gauge}
        tone="amber"
        title="Langfuse 导出配置"
        desc="导出仅包含受限元数据，不发送对话或记忆内容；配置在服务重启后生效"
        action={
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              settings.active
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-surface-2 text-muted-foreground'
            }`}
          >
            {settings.active ? '导出器已启动' : '导出器未启动'}
            {settings.configured ? ' · 已配密钥' : ' · 未配密钥'}
          </span>
        }
      >
        {settings.active && (
          <div className="rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs text-muted-foreground">
            {settings.exportCounts
              ? `本次启动后：已发送 ${settings.exportCounts.exported} 条，发送失败 ${settings.exportCounts.failed} 条，丢弃 ${settings.exportCounts.dropped} 条。`
              : ''}
            服务接受请求不代表数据已出现在控制台；刷新页面可更新计数。
          </div>
        )}
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-lg border border-border bg-background px-4 py-2.5">
          <div>
            <Label htmlFor="langfuse-enabled" className="text-sm font-medium">
              启用 Langfuse
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">
              开启后在服务重启时自动上报运行指标
            </p>
          </div>
          <Switch
            id="langfuse-enabled"
            checked={settings.enabled}
            onCheckedChange={(checked) =>
              setSettings({ ...settings, enabled: checked })
            }
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="langfuse-origin" className="text-xs text-muted-foreground">
              项目地址
            </Label>
            <Input
              id="langfuse-origin"
              type="url"
              className="bg-background"
              value={settings.origin}
              onChange={(event) =>
                setSettings({ ...settings, origin: event.target.value })
              }
              placeholder="https://cloud.langfuse.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="langfuse-sample" className="text-xs text-muted-foreground">
              采样比例（0 到 1）
            </Label>
            <Input
              id="langfuse-sample"
              type="number"
              className="bg-background"
              min="0"
              max="1"
              step="0.01"
              value={settings.sampleRate}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  sampleRate: Number(event.target.value),
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="langfuse-pk" className="text-xs text-muted-foreground">
              Public Key
            </Label>
            <Input
              id="langfuse-pk"
              autoComplete="off"
              className="bg-background"
              value={publicKey}
              onChange={(event) => setPublicKey(event.target.value)}
              placeholder={settings.configured ? '留空以保留现有密钥' : '输入 Public Key'}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="langfuse-sk" className="text-xs text-muted-foreground">
              Secret Key
            </Label>
            <Input
              id="langfuse-sk"
              type="password"
              autoComplete="new-password"
              className="bg-background"
              value={secretKey}
              onChange={(event) => setSecretKey(event.target.value)}
              placeholder={settings.configured ? '留空以保留现有密钥' : '输入 Secret Key'}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          密钥保存在宿主机加密存储中，保存后不会显示。替换时须同时输入两个密钥。
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {restart && (
          <p
            role="status"
            className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3.5 py-2 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
          >
            已保存，重启服务后生效。
          </p>
        )}
        {testResult && (
          <p
            role="status"
            className="rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground"
          >
            {testResult}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button type="button" disabled={busy} onClick={() => void save()}>
            保存配置
          </Button>
          {settings.configured && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void testConnection()}
            >
              测试已保存的配置
            </Button>
          )}
          {settings.configured && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void remove()}
            >
              移除配置和密钥
            </Button>
          )}
        </div>
      </Section>
    </div>
  );
}
