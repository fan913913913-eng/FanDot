import { appIconUrl, mifanAvatarUrl } from '../utils/brand';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Loader2,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  clearGuestCredentials,
  hasManualGuestLogout,
  loadGuestCredentials,
  useAuthStore,
} from '../stores/auth';
import { LogoLoading } from '../components/common/LogoLoading';
import { api } from '../api/client';
import { extractErrorMessage } from '../utils/error';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  exactTextInputProps,
  usernameInputProps,
} from '../utils/identity-input';

interface RegisterStatus {
  allowRegistration: boolean;
  requireInviteCode: boolean;
}

type Tab = 'login' | 'register';

const FEATURE_HIGHLIGHTS = [
  {
    icon: BrainCircuit,
    tone: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    title: '长期记忆 · 冲突拦截',
    subtitle: '矛盾规则自动暂存，一键裁决',
  },
  {
    icon: Users,
    tone: 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/20',
    title: '多 Dot 协同群聊',
    subtitle: '研究员 + 审稿人 @ 分工评审',
  },
  {
    icon: Target,
    tone: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/20',
    title: '长目标按轮推进',
    subtitle: '分日交付成果卡片，动态纠偏',
  },
  {
    icon: ShieldCheck,
    tone: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/20',
    title: '独立空间 · F5 不丢',
    subtitle: '持久运行，体验账号完全隔离',
  },
] as const;

function generateSimpleGuestCredentials(): {
  username: string;
  password: string;
} {
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  const tail = String(Math.floor(10 + Math.random() * 90));
  return {
    username: `fan_${digits}`,
    password: `fan${digits}${tail}`,
  };
}

function markPostLoginExperienceHint() {
  try {
    sessionStorage.setItem('fandot.show_experience_hint', '1');
  } catch {
    /* ignore storage errors */
  }
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(
    searchParams.get('tab') === 'register' ? 'register' : 'login',
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [autoLoginNotice, setAutoLoginNotice] = useState('');
  const [showGuestHint, setShowGuestHint] = useState(true);
  const autoLoginTriedRef = useRef(false);
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const guestLogin = useAuthStore((state) => state.guestLogin);
  const register = useAuthStore((state) => state.register);
  const initialized = useAuthStore((state) => state.initialized);
  const checkStatus = useAuthStore((state) => state.checkStatus);

  const savedGuest = loadGuestCredentials();

  const [loginUsername, setLoginUsername] = useState(
    savedGuest?.username ?? '',
  );
  const [loginPassword, setLoginPassword] = useState(
    savedGuest?.password ?? '',
  );

  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regInviteCode, setRegInviteCode] = useState('');

  useEffect(() => {
    if (initialized === null) {
      checkStatus();
    } else if (initialized === false) {
      navigate('/setup', { replace: true });
    }
  }, [initialized, checkStatus, navigate]);

  useEffect(() => {
    if (initialized !== true || autoLoginTriedRef.current) return;
    if (tab !== 'login') return;
    const saved = loadGuestCredentials();
    if (!saved || hasManualGuestLogout()) return;
    autoLoginTriedRef.current = true;
    setLoginUsername(saved.username);
    setLoginPassword(saved.password);
    setAutoLoginNotice(`正在使用体验账号「${saved.username}」自动登录…`);
    setLoading(true);
    void login(saved.username, saved.password)
      .then(() => {
        const state = useAuthStore.getState();
        if (state.user?.role === 'admin' && state.setupStatus?.needsSetup) {
          navigate('/setup/providers', { replace: true });
          return;
        }
        const mustChange = state.user?.must_change_password;
        if (!mustChange) markPostLoginExperienceHint();
        navigate(mustChange ? '/settings' : '/bots?new=1', { replace: true });
      })
      .catch((err) => {
        setAutoLoginNotice('');
        // The saved guest account can already be gone server-side. Drop it and
        // stay quiet instead of showing a raw 401, so the user simply logs in.
        if (err instanceof Error && err.message === 'Unauthorized') {
          clearGuestCredentials();
          setLoginUsername('');
          setLoginPassword('');
          return;
        }
        setError(
          extractErrorMessage(err) || '自动登录失败，请手动登录或重新游客体验',
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [initialized, tab, login, navigate]);

  const [regStatus, setRegStatus] = useState<RegisterStatus>({
    allowRegistration: true,
    requireInviteCode: true,
  });

  useEffect(() => {
    api
      .get<RegisterStatus>('/api/auth/register/status')
      .then((data) => setRegStatus(data))
      .catch(() => {
        setRegStatus({ allowRegistration: true, requireInviteCode: true });
      });
  }, []);

  const switchTab = (t: Tab) => {
    setTab(t);
    setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(loginUsername, loginPassword);
      const state = useAuthStore.getState();
      if (state.user?.role === 'admin' && state.setupStatus?.needsSetup) {
        navigate('/setup/providers');
        return;
      }
      const mustChange = useAuthStore.getState().user?.must_change_password;
      if (!mustChange) markPostLoginExperienceHint();
      navigate(mustChange ? '/settings' : '/bots?new=1');
    } catch (err) {
      setError(extractErrorMessage(err) || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!/^[a-zA-Z0-9_]{3,32}$/.test(regUsername)) {
      setError('用户名须为 3-32 位字母、数字或下划线');
      return;
    }
    if (regPassword.length < 8) {
      setError('密码长度不能少于 8 位');
      return;
    }
    if (regPassword.length > 128) {
      setError('密码长度不能超过 128 位');
      return;
    }

    setLoading(true);
    try {
      const payload: {
        username: string;
        password: string;
        display_name?: string;
        invite_code?: string;
      } = {
        username: regUsername,
        password: regPassword,
        display_name: regDisplayName || undefined,
      };
      if (regStatus.requireInviteCode || regInviteCode.trim()) {
        payload.invite_code = regInviteCode;
      }
      await register(payload);
      const state = useAuthStore.getState();
      if (state.user?.role === 'admin' && state.setupStatus?.needsSetup) {
        navigate('/setup/providers');
        return;
      }
      const mustChange = useAuthStore.getState().user?.must_change_password;
      if (!mustChange) markPostLoginExperienceHint();
      navigate(mustChange ? '/settings' : '/bots?new=1');
    } catch (err) {
      setError(extractErrorMessage(err) || '注册失败');
    } finally {
      setLoading(false);
    }
  };

  const handleGuestExperience = async () => {
    if (loading || guestLoading) return;
    setShowGuestHint(false);
    setError('');
    setAutoLoginNotice('');
    setTab('login');
    const generated = generateSimpleGuestCredentials();
    setLoginUsername(generated.username);
    setLoginPassword(generated.password);
    setGuestLoading(true);
    try {
      const created = await guestLogin(generated);
      setLoginUsername(created.username);
      setLoginPassword(created.password);
      toast.success(
        `已生成体验账号：${created.username}（密码：${created.password}），下次自动登录`,
        { duration: 6000 },
      );
      markPostLoginExperienceHint();
      navigate('/bots?new=1', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err) || '创建游客体验账号失败，请稍后重试');
    } finally {
      setGuestLoading(false);
    }
  };

  if (initialized !== true) {
    return <LogoLoading full />;
  }

  return (
    <div className="landing-page relative min-h-screen overflow-y-auto overflow-x-hidden flex flex-col">
      <div
        aria-hidden="true"
        className="landing-dot-grid pointer-events-none fixed inset-0 z-0 opacity-70"
      />

      {/* Unified full-width canvas without artificial split divider */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-6 py-6 sm:px-10 lg:px-14 xl:px-20 lg:py-8">
        {/* Top brand bar */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-primary/20 shadow-sm">
              <img
                src={appIconUrl}
                alt="FanDot"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-semibold tracking-tight text-foreground">
                FanDot
              </span>
              <span className="rounded-full border border-primary/25 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-primary">
                米饭
              </span>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-border bg-surface/90 px-3 py-1 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            在线可体验
          </span>
        </header>

        {/* Main balanced content */}
        <main className="my-auto grid w-full grid-cols-1 items-center gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_450px] lg:gap-14 xl:gap-20">
          {/* Left: Rice Intro + 4 Concise Highlights */}
          <section className="order-2 lg:order-1 space-y-8">
            <div className="flex flex-col items-center gap-5 lg:flex-row lg:items-center lg:gap-6">
              <div className="size-24 shrink-0 overflow-hidden rounded-3xl border border-primary/20 shadow-md sm:size-28 xl:size-32">
                <img
                  src={mifanAvatarUrl}
                  alt="米饭"
                  className="size-full object-cover"
                />
              </div>
              <div className="space-y-3 text-center lg:text-left">
                <div className="inline-flex">
                  <span className="landing-badge">
                    <Sparkles className="size-3.5" />
                    <span>您的 Personal Agent</span>
                  </span>
                </div>

                <h1 className="text-4xl font-semibold tracking-tight text-foreground leading-[1.14] sm:text-5xl xl:text-[54px]">
                  您好，我是
                  <span className="landing-emphasis"> 米饭</span>
                </h1>

                <p className="text-base text-muted-foreground sm:text-lg xl:text-xl">
                  您的 Personal Agent · 会记忆、能组队、持续交付
                </p>
              </div>
            </div>

            {/* 2x2 Compact Highlight Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {FEATURE_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="landing-feature-card flex items-start gap-3.5 p-4 xl:p-5 text-left"
                  >
                    <div
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${item.tone}`}
                    >
                      <Icon className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm xl:text-base font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs xl:text-sm text-muted-foreground">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Minimal footer tags */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs text-muted-foreground">
              <span className="rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                独立隔离工作区
              </span>
              <span className="rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                全量权限开放
              </span>
              <span className="rounded-full border border-border/80 bg-surface/80 px-3 py-1">
                内置气泡引导体验
              </span>
            </div>
          </section>

          {/* Right: Auth card sitting directly on the unified canvas */}
          <section className="order-1 lg:order-2 flex justify-center lg:justify-end">
            <div className="landing-auth-surface w-full">
            {/* Compact header */}
            <div className="flex items-center gap-3 pb-5 mb-5 border-b border-border/70">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-primary/20 shadow-xs">
                <img
                  src={appIconUrl}
                  alt="FanDot"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="text-left">
                <h2 className="text-lg font-semibold text-foreground">
                  {tab === 'login' ? '进入米饭工作台' : '注册新账号'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {tab === 'login' ? '免注册一键体验，或账密登录' : '默认开放全部权限'}
                </p>
              </div>
            </div>

            {autoLoginNotice && !error && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-xl border border-primary/25 bg-brand-50/80 p-3 text-left text-xs text-primary"
              >
                <Loader2 className="size-3.5 shrink-0 animate-spin" />
                <span>{autoLoginNotice}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-error/30 bg-error-bg p-3 text-left"
              >
                <p className="text-xs leading-5 text-error">{error}</p>
              </div>
            )}

            {tab === 'login' && (
              <>
                {/* One-click guest + concise floating callout */}
                <div className="relative mb-5">
                  {showGuestHint && !autoLoginNotice && !guestLoading && (
                    <div
                      role="dialog"
                      aria-label="一键游客体验引导提示"
                      className="landing-guest-callout relative mb-3 rounded-xl border border-primary/35 bg-gradient-to-r from-brand-50 via-background to-amber-50/60 dark:from-brand-50/90 dark:via-surface dark:to-amber-950/30 px-3.5 py-2.5 shadow-md"
                    >
                      <button
                        type="button"
                        onClick={() => setShowGuestHint(false)}
                        aria-label="关闭提示"
                        className="absolute top-2 right-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                      <div className="flex items-center gap-2.5 pr-5 text-left">
                        <div className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                          <MousePointerClick className="size-4" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-foreground">
                            点下方按钮 1 秒免注册体验
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            自动生成账密 · 下次自动登录
                          </div>
                        </div>
                      </div>
                      <div
                        aria-hidden="true"
                        className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-primary/35 bg-background dark:bg-surface"
                      />
                    </div>
                  )}

                  <Button
                    type="button"
                    disabled={loading || guestLoading}
                    onClick={() => void handleGuestExperience()}
                    className="landing-guest-cta w-full h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-sm shadow-sm cursor-pointer"
                  >
                    {guestLoading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Sparkles className="size-4" />
                    )}
                    <span>
                      {guestLoading ? '正在进入工作台...' : '一键游客体验'}
                    </span>
                    {!guestLoading && <ArrowRight className="size-4" />}
                  </Button>

                  {savedGuest && (
                    <div className="mt-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-surface/90 px-3 py-1.5 text-[11px] text-muted-foreground border border-border/60">
                      <UserCheck className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">
                        上次账号：
                        <span className="font-mono font-semibold text-foreground">
                          {savedGuest.username}
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                <div className="my-4 flex items-center gap-2.5 text-[11px] text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  <span>账密登录</span>
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form onSubmit={handleLogin} className="text-left">
                  <div className="mb-3">
                    <Label
                      htmlFor="login-username"
                      className="mb-1.5 text-xs font-medium text-muted-foreground"
                    >
                      用户名
                    </Label>
                    <Input
                      id="login-username"
                      name="username"
                      type="text"
                      {...usernameInputProps}
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="请输入用户名"
                      required
                      className="h-10 bg-background/70"
                    />
                  </div>

                  <div className="mb-4">
                    <Label
                      htmlFor="login-password"
                      className="mb-1.5 text-xs font-medium text-muted-foreground"
                    >
                      密码
                    </Label>
                    <Input
                      id="login-password"
                      name="password"
                      type="password"
                      {...exactTextInputProps}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="请输入密码"
                      required
                      className="h-10 bg-background/70"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="outline"
                    disabled={loading || guestLoading}
                    className="w-full h-10 font-medium cursor-pointer"
                  >
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {loading ? '登录中...' : '登录'}
                  </Button>
                </form>

                {regStatus.allowRegistration && (
                  <p className="mt-4 text-center text-xs text-muted-foreground">
                    {regStatus.requireInviteCode ? '有邀请码？' : '还没有账号？'}
                    <button
                      type="button"
                      onClick={() => switchTab('register')}
                      className="ml-1 font-medium text-primary hover:text-primary/80 cursor-pointer"
                    >
                      去注册
                    </button>
                  </p>
                )}
              </>
            )}

            {tab === 'register' && (
              <>
                <form onSubmit={handleRegister} className="text-left">
                  {regStatus.requireInviteCode && (
                    <div className="mb-3">
                      <Label
                        htmlFor="reg-invite"
                        className="mb-1.5 text-xs font-medium text-muted-foreground"
                      >
                        邀请码
                      </Label>
                      <Input
                        id="reg-invite"
                        name="invite_code"
                        type="text"
                        {...exactTextInputProps}
                        autoComplete="off"
                        value={regInviteCode}
                        onChange={(e) => setRegInviteCode(e.target.value)}
                        placeholder="请输入邀请码"
                        required
                        autoFocus
                        className="h-10 bg-background/70 font-mono"
                      />
                    </div>
                  )}

                  <div className="mb-3">
                    <Label
                      htmlFor="reg-username"
                      className="mb-1.5 text-xs font-medium text-muted-foreground"
                    >
                      用户名
                    </Label>
                    <Input
                      id="reg-username"
                      name="username"
                      type="text"
                      {...usernameInputProps}
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="3-32 位字母、数字或下划线"
                      required
                      autoFocus={!regStatus.requireInviteCode}
                      className="h-10 bg-background/70"
                    />
                  </div>

                  <div className="mb-3">
                    <Label
                      htmlFor="reg-display"
                      className="mb-1.5 text-xs font-medium text-muted-foreground"
                    >
                      显示名称{' '}
                      <span className="font-normal opacity-70">(可选)</span>
                    </Label>
                    <Input
                      id="reg-display"
                      type="text"
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="留空默认用用户名"
                      className="h-10 bg-background/70"
                    />
                  </div>

                  <div className="mb-5">
                    <Label
                      htmlFor="reg-password"
                      className="mb-1.5 text-xs font-medium text-muted-foreground"
                    >
                      密码
                    </Label>
                    <Input
                      id="reg-password"
                      name="password"
                      type="password"
                      {...exactTextInputProps}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="至少 8 位"
                      required
                      className="h-10 bg-background/70"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 font-medium cursor-pointer"
                  >
                    {loading && <Loader2 className="size-4 animate-spin" />}
                    {loading ? '注册中...' : '注册'}
                  </Button>
                </form>

                <p className="mt-4 text-center text-xs text-muted-foreground">
                  已有账号？
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="ml-1 font-medium text-primary hover:text-primary/80 cursor-pointer"
                  >
                    返回登录 / 游客体验
                  </button>
                </p>
              </>
            )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
