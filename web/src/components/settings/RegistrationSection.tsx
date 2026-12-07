import { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import { Switch } from '@/components/ui/switch';
import { api } from '../../api/client';
import { SettingsCard as Section } from './SettingsCard';
import { getErrorMessage } from './types';

export function RegistrationSection() {
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [requireInviteCode, setRequireInviteCode] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<{
        allowRegistration: boolean;
        requireInviteCode: boolean;
        updatedAt: string | null;
      }>('/api/config/registration');
      setAllowRegistration(data.allowRegistration);
      setRequireInviteCode(data.requireInviteCode);
      setUpdatedAt(data.updatedAt);
    } catch {
      // ignore — keep defaults
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const saveConfig = useCallback(async (allow: boolean, invite: boolean) => {
    setSaving(true);
    try {
      const data = await api.put<{
        allowRegistration: boolean;
        requireInviteCode: boolean;
        updatedAt: string | null;
      }>('/api/config/registration', {
        allowRegistration: allow,
        requireInviteCode: invite,
      });
      setAllowRegistration(data.allowRegistration);
      setRequireInviteCode(data.requireInviteCode);
      setUpdatedAt(data.updatedAt);
      toast.success('注册配置已保存');
    } catch (err) {
      toast.error(getErrorMessage(err, '保存注册配置失败'));
    } finally {
      setSaving(false);
    }
  }, []);

  if (loading) {
    return (
      <Section icon={UserPlus} tone="blue" title="注册开放与邀请码">
        <div className="text-sm text-muted-foreground">加载中...</div>
      </Section>
    );
  }

  return (
    <Section
      icon={UserPlus}
      tone="blue"
      title="注册开放与邀请码"
      desc="控制是否允许新用户注册以及注册时是否必须填写邀请码"
    >
      <div className="divide-y divide-border/70">
        <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
          <div>
            <div className="text-sm font-medium text-foreground">允许注册</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              关闭后注册入口不可用
            </div>
          </div>
          <Switch
            aria-label="允许注册"
            checked={allowRegistration}
            disabled={saving}
            onCheckedChange={(checked) =>
              void saveConfig(checked, requireInviteCode)
            }
          />
        </div>

        <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
          <div>
            <div className="text-sm font-medium text-foreground">需要邀请码</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {allowRegistration
                ? '关闭后任何人都可以直接注册'
                : '注册已关闭；该规则会在重新开放注册后继续生效'}
            </div>
          </div>
          <Switch
            aria-label="需要邀请码"
            checked={requireInviteCode}
            disabled={saving || !allowRegistration}
            onCheckedChange={(checked) =>
              void saveConfig(allowRegistration, checked)
            }
          />
        </div>
      </div>

      <div className="border-t border-border/70 pt-3 text-xs text-muted-foreground">
        最近保存：
        {updatedAt ? new Date(updatedAt).toLocaleString('zh-CN') : '未记录'}
      </div>
    </Section>
  );
}
