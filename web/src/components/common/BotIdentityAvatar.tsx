import type { BotDisplayIdentity } from '../../../../src/personal-agent/team-product-types';
import { mifanAvatarUrl } from '../../utils/brand';
import { BotAvatar, type BotAvatarProps } from './BotAvatar';

const MIFAN_NAMES = new Set(['米饭', 'Miniclaw', 'MiniClaw', 'FanDot', 'OpenDot']);

/** The surrounding product row retains its visible name/status and control label. */
export function BotIdentityAvatar({
  bot,
  state = 'idle',
  size = 'sm',
}: {
  bot: BotDisplayIdentity;
  state?: BotAvatarProps['state'];
  size?: BotAvatarProps['size'];
}) {
  const isMifan = MIFAN_NAMES.has((bot.name || '').trim());
  const resolvedImageUrl =
    bot.avatar_url || (isMifan && !bot.avatar_emoji ? mifanAvatarUrl : undefined);
  return (
    <BotAvatar
      botId={bot.profile_id}
      name={bot.name}
      imageUrl={resolvedImageUrl}
      emoji={bot.avatar_emoji}
      color={bot.avatar_color}
      shape={bot.avatar_shape}
      state={state}
      size={size}
      decorative
    />
  );
}
