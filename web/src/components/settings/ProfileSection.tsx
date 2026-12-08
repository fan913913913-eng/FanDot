import { useEffect, useRef, useState } from 'react';
import { Loader2, Trash2, Upload, User } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmojiAvatar } from '@/components/common/EmojiAvatar';
import { PresetAvatarPicker } from '@/components/agents/QuickBotDialog';
import { presetAvatarFile } from '../../utils/preset-avatars';
import { useAuthStore } from '../../stores/auth';
import { usernameInputProps } from '../../utils/identity-input';
import { SettingsCard as Section } from './SettingsCard';
import { getErrorMessage } from './types';

export function ProfileSection() {
  const { user: currentUser, updateProfile, uploadAvatar } = useAuthStore();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(
    null,
  );
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<
    string | null
  >(null);
  const [presetAvatarUrl, setPresetAvatarUrl] = useState<string | null>(null);
  const [pendingAvatarReset, setPendingAvatarReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const clearPendingAvatar = () => {
    setPendingAvatarFile(null);
    setPendingAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  useEffect(() => {
    setUsername(currentUser?.username || '');
    setDisplayName(currentUser?.display_name || '');
    setAvatarUrl(currentUser?.avatar_url ?? null);
  }, [
    currentUser?.username,
    currentUser?.display_name,
    currentUser?.avatar_url,
  ]);

  const handleSave = async () => {
    setSaving(true);
    try {
      let nextAvatarUrl = avatarUrl;
      if (pendingAvatarReset) {
        nextAvatarUrl = null;
      } else if (pendingAvatarFile || presetAvatarUrl) {
        const file =
          pendingAvatarFile ?? (await presetAvatarFile(presetAvatarUrl!));
        nextAvatarUrl = await uploadAvatar(file, 'user');
      }
      await updateProfile({
        username: username.trim(),
        display_name: displayName.trim(),
        avatar_url: nextAvatarUrl,
      });
      setAvatarUrl(nextAvatarUrl);
      clearPendingAvatar();
      setPresetAvatarUrl(null);
      setPendingAvatarReset(false);
      toast.success('个人资料已更新');
    } catch (error) {
      toast.error(getErrorMessage(error, '更新个人资料失败'));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';

    if (file.size > 3 * 1024 * 1024) {
      toast.error('图片文件不能超过 3MB');
      return;
    }
    if (
      !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(
        file.type,
      )
    ) {
      toast.error('仅支持 jpg、png、gif、webp 格式');
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setPendingAvatarFile(file);
    setPendingAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setPresetAvatarUrl(null);
    setPendingAvatarReset(false);
  };

  const handlePresetAvatar = (url: string | null) => {
    setPresetAvatarUrl(url);
    clearPendingAvatar();
    setPendingAvatarReset(false);
  };

  const handleRemoveAvatar = () => {
    clearPendingAvatar();
    setPresetAvatarUrl(null);
    setPendingAvatarReset((prev) => !prev);
  };

  return (
    <div className="space-y-4">
      <Section
        icon={User}
        title="个人资料"
        desc="用于标识当前登录用户，不会改变 FanDot 或自定义智能体的名称"
      >
        <div className="flex items-center gap-4">
          <EmojiAvatar
            imageUrl={
              pendingAvatarPreview ||
              presetAvatarUrl ||
              (pendingAvatarReset ? null : avatarUrl)
            }
            emoji={currentUser?.avatar_emoji}
            color={currentUser?.avatar_color}
            fallbackChar={displayName || username}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">
              {displayName || username || '未设置'}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {currentUser?.role === 'admin' ? '管理员' : '普通成员'} ·{' '}
              {currentUser?.status === 'active' ? '已启用' : '已禁用'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label
              htmlFor="profile-username"
              className="mb-1 text-xs text-muted-foreground"
            >
              登录用户名
            </Label>
            <Input
              id="profile-username"
              name="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              {...usernameInputProps}
            />
          </div>
          <div>
            <Label
              htmlFor="profile-display-name"
              className="mb-1 text-xs text-muted-foreground"
            >
              显示名称
            </Label>
            <Input
              id="profile-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>
        </div>

        <div className="space-y-3">
          <Label className="text-xs text-muted-foreground">头像</Label>
          <div>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              className="hidden"
              onChange={handleAvatarUpload}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Upload className="size-3.5" />
                {pendingAvatarPreview ? '更换图片' : '上传图片'}
              </Button>
              {(pendingAvatarPreview || presetAvatarUrl || avatarUrl) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={handleRemoveAvatar}
                >
                  <Trash2 className="size-3.5" />
                  {pendingAvatarReset ? '撤销移除' : '移除图片'}
                </Button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              jpg、png、gif 或 webp，最大 3MB；点「保存个人资料」后才会生效。
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] text-muted-foreground">
              或者从这些头像里直接选一个
            </p>
            <PresetAvatarPicker
              selected={presetAvatarUrl}
              disabled={saving}
              onSelect={handlePresetAvatar}
            />
          </div>
        </div>

        <Button
          onClick={handleSave}
          disabled={saving || !username.trim()}
          size="sm"
        >
          {saving && <Loader2 className="size-4 animate-spin" />}
          保存个人资料
        </Button>
      </Section>
    </div>
  );
}
