import brandIconUrl from '../../../assets/miniclaw-icon.svg?no-inline';
import mifanAvatarAsset from '../../../assets/mifan.jpg';

// Vite fingerprints the FanDot geometric emblem and 米饭 avatar so cached legacy PNGs cannot replace them.
export const appIconUrl = brandIconUrl;
export const mifanAvatarUrl = mifanAvatarAsset;
export const appNotificationIconUrl = `${import.meta.env.BASE_URL}icons/icon-192.png?v=${encodeURIComponent(brandIconUrl)}`;

/** Presentation only. Keep persisted compatibility keys and custom site names. */
export function productAppName(name?: string | null): string {
  return !name || ['Miniclaw', 'MiniClaw', 'OpenDot'].includes(name)
    ? 'FanDot'
    : name;
}
