import { lazy, Suspense, useCallback, useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AdvancedNavigation } from '../components/layout/AdvancedNavigation';
import { SettingsDrawerTrigger } from '../components/layout/SettingsDrawer';
import { toast } from 'sonner';

import { useAuthStore } from '../stores/auth';
import { SettingsNav } from '../components/settings/SettingsNav';
import { ClaudeProviderSection } from '../components/settings/ClaudeProviderSection';
import { RegistrationSection } from '../components/settings/RegistrationSection';
import { ProfileSection } from '../components/settings/ProfileSection';
import { PreferencesSection } from '../components/settings/PreferencesSection';
import { SecuritySection } from '../components/settings/SecuritySection';
import { AboutSection } from '../components/settings/AboutSection';
import { AppearanceSection } from '../components/settings/AppearanceSection';
import { MainAgentIdentitySection } from '../components/settings/MainAgentIdentitySection';
import { MainAgentCapabilitiesSection } from '../components/settings/MainAgentCapabilitiesSection';
import { Mem0PrivateSection } from '../components/settings/Mem0PrivateSection';
import { LangfuseSection } from '../components/settings/LangfuseSection';
import { DeviceControlSection } from '../components/settings/DeviceControlSection';
import {
  HostIntegrationSettingsSection,
  SystemSettingsSection,
} from '../components/settings/SystemSettingsSection';
import { UserChannelsSection } from '../components/settings/UserChannelsSection';
import { SuggestionsAdminSection } from '../components/settings/SuggestionsAdminSection';
import { UsersPage } from './UsersPage';
import { MonitorPage } from './MonitorPage';
import type { SettingsTab } from '../components/settings/types';

const BillingPage = lazy(() => import('./BillingPage'));

const VALID_TABS: SettingsTab[] = [
  'claude',
  'registration',
  'appearance',
  'system',
  'main-agent',
  'host-integration',
  'observability',
  'billing',
  'profile',
  'preferences',
  'my-channels',
  'security',
  'device-control',
  'groups',
  'agent-profiles',
  'memory',
  'mem0-private',
  'skills',
  'mcp-servers',
  'plugins',
  'users',
  'suggestions',
  'about',
  'bindings',
  'usage',
  'monitor',
];
const SYSTEM_TABS: SettingsTab[] = [
  'claude',
  'registration',
  'appearance',
  'system',
  'main-agent',
  'host-integration',
  'observability',
];
const FULLPAGE_TABS: SettingsTab[] = ['users', 'monitor', 'billing'];

const LEGACY_TAB_ROUTES: Partial<Record<SettingsTab, string>> = {
  groups: '/chat',
  'agent-profiles': '/agent-profiles',
  memory: '/memory',
  skills: '/capabilities/skills',
  'mcp-servers': '/capabilities/mcp',
  plugins: '/capabilities/plugins',
  bindings: '/settings?tab=my-channels&view=bindings',
  usage: '/usage',
};

export function SettingsPage() {
  const { user: currentUser } = useAuthStore();
  const hasBillingPermission = useAuthStore((state) =>
    state.hasPermission('manage_billing'),
  );
  const [searchParams, setSearchParams] = useSearchParams();

  const hasSystemConfigPermission =
    currentUser?.role === 'admin' ||
    !!currentUser?.permissions.includes('manage_system_config');
  const mustChangePassword = !!currentUser?.must_change_password;
  const canManageSystemConfig =
    hasSystemConfigPermission && !mustChangePassword;
  const canManageBilling = hasBillingPermission && !mustChangePassword;
  const canManageUsers =
    currentUser?.role === 'admin' ||
    !!currentUser?.permissions.includes('manage_users') ||
    !!currentUser?.permissions.includes('manage_invites') ||
    !!currentUser?.permissions.includes('view_audit_log');

  const defaultTab: SettingsTab = 'profile';
  const rawTabValue = searchParams.get('tab');
  // Keep bookmarks and already-open tabs from the retired automation page on
  // the closest remaining settings surface instead of falling back to models.
  const rawTab = (
    rawTabValue === 'automation' ? 'system' : rawTabValue
  ) as SettingsTab | null;

  const activeTab = useMemo((): SettingsTab => {
    if (mustChangePassword) return 'security';
    const raw = rawTab;
    if (raw && VALID_TABS.includes(raw)) {
      if (SYSTEM_TABS.includes(raw) && !canManageSystemConfig)
        return defaultTab;
      if (
        (raw === 'main-agent' ||
          raw === 'host-integration' ||
          raw === 'observability' ||
          raw === 'suggestions' ||
          raw === 'registration' ||
          raw === 'users') &&
        currentUser?.role !== 'admin'
      ) {
        return defaultTab;
      }
      if (raw === 'monitor' && !canManageSystemConfig) return defaultTab;
      if (raw === 'billing' && !canManageBilling) return defaultTab;
      if (raw === 'users' && !canManageUsers) return defaultTab;
      return raw;
    }
    return defaultTab;
  }, [
    rawTab,
    canManageSystemConfig,
    canManageUsers,
    canManageBilling,
    mustChangePassword,
    defaultTab,
    currentUser?.role,
  ]);

  const handleTabChange = useCallback(
    (tab: SettingsTab) => {
      setSearchParams({ tab }, { replace: true });
    },
    [setSearchParams],
  );

  const sectionTitle: Record<SettingsTab, string> = {
    claude: '模型配置',
    registration: '注册策略',
    appearance: '常规与品牌',
    system: '运行与容量',
    'main-agent': '主 FanDot',
    'host-integration': '宿主机集成',
    observability: 'Langfuse 观测',
    billing: '计费管理',
    profile: '个人资料',
    preferences: '常规',
    'my-channels': '消息渠道',
    security: '安全与设备',
    'device-control': '电脑与浏览器',
    groups: '会话管理',
    'agent-profiles': '智能体',
    memory: 'Workspace Memory',
    'mem0-private': 'Dot 记忆',
    skills: '技能(Skill)管理',
    'mcp-servers': 'MCP 服务器',
    plugins: '插件 (Plugins)',
    users: '用户与访问',
    suggestions: '用户建议',
    about: '关于',
    bindings: '渠道绑定',
    usage: '用量统计',
    monitor: '运行状态',
  };

  const sectionDescription: Partial<Record<SettingsTab, string>> = {
    'device-control':
      '连接本机设备后，可在会话中为选定工具授权；设备离线或未授权时不会执行操作。',
    profile: '管理您的登录用户名、显示名称与个人头像。',
    'mem0-private':
      '管理 Dot 私聊的跨会话记忆连接与每个 Dot 的单独召回、提取授权。',
    preferences: '配置外观主题、字体风格、桌面通知与消息发送偏好。',
    'my-channels': '接入外部消息渠道账号，并配置群聊默认响应与已接入会话绑定。',
    security: '修改登录密码、管理当前账户的已登录设备会话与安全登出。',
    observability:
      '连接 Langfuse 查看受限运行指标与调用追踪，不导出对话正文或记忆内容。',
    appearance: '自定义站点名称与品牌标识，不影响智能体自身名称。',
    claude: '管理模型提供商连接、默认模型与健康状态。',
    'main-agent':
      '管理主智能体的头像、默认模型、系统附加能力、宿主机配置继承和上下文压缩策略。',
    system: '管理工作区运行边界、日志保留、执行容量与额度墙回退模型。',
    'host-integration':
      '管理宿主机 Claude 目录、管理员纯宿主机模式以及共享 Plugin Catalog 来源。',
    registration: '控制用户注册开放状态、邀请码要求与认证限流策略。',
    suggestions: '查看所有用户在新会话页面提交的产品建议与反馈（仅管理员可见）。',
    about: '查看 FanDot（米饭）的版本信息、核心设计与问题反馈入口。',
  };

  const legacyRoute =
    !mustChangePassword && rawTab ? LEGACY_TAB_ROUTES[rawTab] : undefined;
  if (legacyRoute) return <Navigate to={legacyRoute} replace />;

  return (
    <div
      data-settings-page="true"
      className="product-advanced-page min-h-full bg-background min-[1101px]:flex min-[1101px]:items-start"
    >
      {/* Mobile header */}
      <div className="min-[1101px]:hidden sticky top-0 z-10 flex min-h-14 items-center gap-2 border-b border-border bg-background px-3">
        <SettingsDrawerTrigger className="shrink-0 px-2" aria-label="返回设置">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>设置</span>
        </SettingsDrawerTrigger>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {sectionTitle[activeTab]}
        </span>
        <AdvancedNavigation mobile />
      </div>

      <SettingsNav
        mode="desktop"
        activeTab={activeTab}
        onTabChange={handleTabChange}
        canManageSystemConfig={canManageSystemConfig}
        isAdmin={currentUser?.role === 'admin'}
        mustChangePassword={mustChangePassword}
      />

      <div data-settings-content="true" className="min-w-0 flex-1">
        {FULLPAGE_TABS.includes(activeTab) ? (
          <>
            {activeTab === 'users' && <UsersPage />}
            {activeTab === 'monitor' && <MonitorPage />}
            {activeTab === 'billing' && (
              <Suspense fallback={null}>
                <BillingPage managementOnly />
              </Suspense>
            )}
          </>
        ) : (
          <div className="px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="mx-auto max-w-4xl space-y-5">
              <header className="border-b border-border/75 pb-4">
                <h1 className="product-page-title">
                  {sectionTitle[activeTab]}
                </h1>
                {sectionDescription[activeTab] && (
                  <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">
                    {sectionDescription[activeTab]}
                  </p>
                )}
              </header>

              {mustChangePassword && (
                <div className="rounded-xl border border-warning/20 bg-warning-bg px-4 py-3 text-sm text-warning">
                  检测到首次登录或管理员重置密码，请先在“安全与设备”中修改密码；完成前其他设置暂不可用。
                </div>
              )}

              {activeTab === 'system' ? (
                <SystemSettingsSection scope="runtime" />
              ) : activeTab === 'main-agent' ||
                activeTab === 'host-integration' ? (
                <div className="space-y-5">
                  {activeTab === 'main-agent' && <MainAgentIdentitySection />}
                  {activeTab === 'main-agent' && (
                    <MainAgentCapabilitiesSection />
                  )}
                  <HostIntegrationSettingsSection
                    scope={activeTab === 'main-agent' ? 'main-agent' : 'host'}
                  />
                </div>
              ) : (
                <>
                  {activeTab === 'claude' && (
                    <ClaudeProviderSection
                      setNotice={(message) => message && toast.success(message)}
                      setError={(message) => message && toast.error(message)}
                    />
                  )}
                  {activeTab === 'registration' && (
                    <div className="space-y-5">
                      <RegistrationSection />
                      <SystemSettingsSection scope="security" />
                    </div>
                  )}
                  {activeTab === 'appearance' && <AppearanceSection />}
                  {activeTab === 'profile' && <ProfileSection />}
                  {activeTab === 'mem0-private' && <Mem0PrivateSection />}
                  {activeTab === 'observability' && <LangfuseSection />}
                  {activeTab === 'device-control' && <DeviceControlSection />}
                  {activeTab === 'preferences' && <PreferencesSection />}
                  {activeTab === 'my-channels' && <UserChannelsSection />}
                  {activeTab === 'security' && <SecuritySection />}
                  {activeTab === 'suggestions' &&
                    currentUser?.role === 'admin' && (
                      <SuggestionsAdminSection />
                    )}
                  {activeTab === 'about' && <AboutSection />}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
