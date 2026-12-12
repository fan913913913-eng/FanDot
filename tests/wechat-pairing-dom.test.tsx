// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { api, apiFetch } from '../web/src/api/client';
import { ChannelAccountsManager } from '../web/src/components/settings/ChannelAccountsManager';
import type { ChannelAccountStatusEvent } from '../web/src/stores/channel-accounts';

vi.mock('../web/src/api/client', () => ({
  api: { get: vi.fn(), post: vi.fn() },
  apiFetch: vi.fn(),
}));
vi.mock('../web/src/stores/chat', () => {
  const state = { groups: {}, loadGroups: async () => {} };
  return {
    useChatStore: (select: (s: typeof state) => unknown) => select(state),
  };
});
const events = vi.hoisted(
  () => new Set<(event: ChannelAccountStatusEvent) => void>(),
);
vi.mock('../web/src/api/ws', () => ({
  wsManager: {
    on: (
      _type: string,
      handler: (event: ChannelAccountStatusEvent) => void,
    ) => {
      events.add(handler);
      return () => events.delete(handler);
    },
  },
}));

test('WeChat re-scan unlocks the account pairing command, and expiry hides it', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const base = '/api/channel-accounts/selected';
  const expired = {
    id: 'selected',
    name: 'WeChat',
    provider: 'wechat',
    enabled: true,
    auth_mode: 'qr_session',
    auth_status: 'revoked',
    has_credentials: false,
    transport_status: 'disconnected',
    status: 'disconnected',
  };
  const pending = { ...expired, auth_status: 'awaiting_scan' };
  const active = {
    ...expired,
    auth_status: 'authorized',
    has_credentials: true,
    transport_status: 'connected',
    status: 'connected',
  };
  vi.mocked(api.get).mockImplementation(async (path) => {
    if (path === '/api/channel-accounts')
      return {
        accounts: [
          expired,
          { ...expired, id: 'hidden', provider: 'telegram', name: 'Hidden Bot' },
          { ...expired, id: 'second', provider: 'feishu', name: 'Feishu Bot' },
        ],
      };
    if (path === base + '/paired-chats') return { chats: [] };
    throw new Error(path);
  });
  vi.mocked(apiFetch).mockResolvedValue({
    account: active,
    onboarding: active,
  });
  vi.mocked(api.post).mockImplementation(async (path) => {
    if (path === base + '/onboarding')
      return {
        account: pending,
        onboarding: { ...pending, qrcodeUrl: 'data:image/png;base64,AA==' },
      };
    if (path === base + '/pairing-code')
      return { code: 'ABC123', ttlSeconds: 300 };
    throw new Error(path);
  });
  const button = (text: string) => {
    const found = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === text,
    );
    expect(found, text).toBeDefined();
    return found!;
  };
  try {
    await act(async () => root.render(<ChannelAccountsManager />));
    expect(host.textContent).toContain('Feishu Bot');
    expect(host.textContent).not.toContain('Hidden Bot');
    await act(async () => button('扫码连接').click());
    expect(document.querySelector('img[alt="微信 登录二维码"]')).toBeTruthy();
    expect(button('生成配对码').disabled).toBe(true);
    expect(apiFetch).not.toHaveBeenCalled();
    await act(async () => button('刷新状态').click());
    expect(apiFetch).toHaveBeenCalledWith(base + '/onboarding/status', {
      timeoutMs: 45_000,
    });
    expect(button('生成配对码').disabled).toBe(false);
    await act(async () => button('生成配对码').click());
    expect(document.body.textContent).toContain('/pair ABC123');
    await act(async () => {
      events.forEach((notify) =>
        notify({
          accountId: 'selected',
          authStatus: 'revoked',
          transportStatus: 'disconnected',
        }),
      );
    });
    expect(document.body.textContent).not.toContain('ABC123');
    expect(button('生成配对码').disabled).toBe(true);
    expect(button('扫码连接').disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
