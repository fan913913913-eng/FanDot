import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Monitor,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DirectoryBrowser } from '../shared/DirectoryBrowser';
import { useChatStore } from '../../stores/chat';
import { useAgentProfilesStore } from '../../stores/agent-profiles';
import {
  getAgentContextSource,
  type CreateWorkspaceOptions,
} from '../../types';
import { workspaceCreationBlockReason } from '../../utils/agent-product';
import { extractErrorMessage } from '../../utils/error';

interface CreateContainerDialogProps {
  open: boolean;
  initialAgentProfileId?: string;
  onClose: () => void;
  onCreated: (jid: string, folder: string) => void;
}



export function CreateContainerDialog({
  open,
  initialAgentProfileId,
  onClose,
  onCreated,
}: CreateContainerDialogProps) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [customCwd, setCustomCwd] = useState('');
  const [selectedAgentProfileId, setSelectedAgentProfileId] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const createFlow = useChatStore((s) => s.createFlow);
  const profiles = useAgentProfilesStore((s) => s.profiles);
  const profilesLoading = useAgentProfilesStore((s) => s.loading);
  const profilesError = useAgentProfilesStore((s) => s.profilesError);
  const loadProfiles = useAgentProfilesStore((s) => s.loadProfiles);
  const selectedProfile = profiles.find(
    (profile) => profile.id === selectedAgentProfileId,
  );
  const inheritsHostClaude =
    getAgentContextSource(
      selectedProfile?.effective_runtime_policy ??
        selectedProfile?.runtime_policy,
    ) === 'host_claude';
  const hostSkillsMode =
    selectedProfile?.runtime_policy.skills.host?.mode ??
    (inheritsHostClaude ? 'inherit' : 'disabled');

  useEffect(() => {
    if (open) void loadProfiles();
  }, [open, loadProfiles]);

  useEffect(() => {
    if (open && initialAgentProfileId)
      setSelectedAgentProfileId(initialAgentProfileId);
  }, [open, initialAgentProfileId]);

  useEffect(() => {
    if (
      !open ||
      initialAgentProfileId ||
      selectedAgentProfileId ||
      profiles.length === 0
    )
      return;
    const defaultProfile =
      profiles.find((profile) => profile.is_default) ?? profiles[0];
    setSelectedAgentProfileId(defaultProfile.id);
  }, [open, initialAgentProfileId, profiles, selectedAgentProfileId]);

  const clearSubmissionErrors = () => {
    setSubmitError(null);
  };

  const reset = () => {
    setName('');
    setAdvancedOpen(false);
    setCustomCwd('');
    setSelectedAgentProfileId('');
    setSubmitError(null);
  };

  const handleClose = () => {
    onClose();
    reset();
  };

  const handleConfirm = async () => {
    const trimmed = name.trim();
    const blocked = workspaceCreationBlockReason({
      name: trimmed,
      submitting: loading,
      profilesLoading,
      profilesError,
      selectedAgentProfileId,
    });
    if (blocked) return;

    clearSubmissionErrors();
    setLoading(true);
    try {
      const options: CreateWorkspaceOptions = { execution_mode: 'host' };
      if (customCwd.trim()) options.custom_cwd = customCwd.trim();
      if (selectedAgentProfileId)
        options.agent_profile_id = selectedAgentProfileId;
      const created = await createFlow(trimmed, options);
      onCreated(created.jid, created.folder);
      handleClose();
    } catch (err) {
      const message = extractErrorMessage(err) || '创建失败，请重试';
      setSubmitError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle>为智能体新建工作区</DialogTitle>
          <DialogDescription>
            工作区提供独立的项目目录、隔离记忆与运行环境；若仅需换个话题继续聊，在对话页点「新会话」即可。
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div>
            <label
              htmlFor="workspace-agent-profile"
              className="mb-2 block text-sm font-medium"
            >
              智能体
            </label>
            <Select
              value={selectedAgentProfileId}
              onValueChange={(value) => {
                setSelectedAgentProfileId(value);
                clearSubmissionErrors();
              }}
              disabled={profilesLoading || profiles.length === 0}
            >
              <SelectTrigger id="workspace-agent-profile" className="w-full">
                <SelectValue
                  placeholder={
                    profilesLoading ? '正在加载智能体...' : '选择智能体'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{profile.name}</span>
                      {profile.is_default && (
                        <span className="text-[10px] text-muted-foreground">
                          默认
                        </span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {profilesError && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-error/20 bg-error-bg px-2.5 py-2 text-xs text-error">
                <span className="min-w-0">
                  智能体列表加载失败：{profilesError}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 flex-shrink-0"
                  onClick={() => void loadProfiles()}
                  disabled={profilesLoading}
                >
                  重试
                </Button>
              </div>
            )}
            {!profilesLoading && !profilesError && profiles.length === 0 && (
              <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                暂无可用智能体，请先到智能体页面创建。
              </p>
            )}
            {profiles.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                {selectedProfile?.identity_prompt ||
                  '使用默认智能体行为，不追加额外身份提示词。'}
              </p>
            )}
          </div>

          {/* Name input */}
          <div>
            <label
              htmlFor="workspace-name"
              className="mb-2 block text-sm font-medium"
            >
              工作区名称
            </label>
            <Input
              id="workspace-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearSubmissionErrors();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirm();
              }}
              placeholder="输入这个智能体工作区的名称"
              autoFocus
            />
          </div>

          {selectedProfile && (
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    运行位置
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Monitor className="h-3.5 w-3.5 text-muted-foreground" />
                    宿主机
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    智能体上下文
                  </div>
                  <div className="mt-1 text-sm font-medium text-foreground">
                    {inheritsHostClaude ? '继承 ~/.claude' : 'FanDot 管理'}
                  </div>
                </div>
              </div>
              <p className="mt-2 border-t pt-2 text-[11px] leading-5 text-muted-foreground">
                {inheritsHostClaude
                  ? `智能体直接在服务器上运行，并会将完整 ~/.claude 作为用户配置层叠加，工作区仍是 cwd；宿主机 Skills：${hostSkillsMode === 'inherit' ? '全部使用' : hostSkillsMode === 'custom' ? `选择 ${selectedProfile?.runtime_policy.skills.host?.ids.length ?? 0} 项` : '不使用'}。`
                  : '智能体直接在服务器上运行，并使用 FanDot 管理的上下文与附加能力。'}
              </p>
            </div>
          )}

          {/* Advanced options */}
          <div className="border rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedOpen(!advancedOpen)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:bg-accent transition-colors cursor-pointer"
            >
              {advancedOpen ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
              高级选项
            </button>
            {advancedOpen && (
              <div className="px-3 pb-3 space-y-3 border-t">
                {/* Host mode: custom cwd */}
                <div className="pt-3 space-y-3">
                  <DirectoryBrowser
                    value={customCwd}
                    onChange={(path) => {
                      setCustomCwd(path);
                      clearSubmissionErrors();
                    }}
                    inputId="workspace-custom-cwd"
                    label="宿主机工作目录（可选）"
                    description="智能体将直接在 FanDot 服务器上的这个目录中运行。"
                    placeholder="默认: data/groups/{folder}/"
                  />
                  <div className="flex items-start gap-2 p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
                    <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      智能体可访问完整文件系统和工具链，请谨慎使用。
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {submitError && (
            <div
              className="rounded-lg border border-error/30 bg-error-bg px-3 py-2 text-sm text-error"
              role="alert"
              aria-live="assertive"
            >
              {submitError}
            </div>
          )}
        </div>

        <DialogFooter className="flex-shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={loading}
          >
            取消
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={
              workspaceCreationBlockReason({
                name,
                submitting: loading,
                profilesLoading,
                profilesError,
                selectedAgentProfileId,
              }) !== null
            }
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            创建
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
