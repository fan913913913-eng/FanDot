import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Ellipsis, ThumbsDown, ThumbsUp } from 'lucide-react';
import type {
  BotGroupMessage,
  BotGroupSnapshot,
} from '../../../../src/bot-groups/types';
import { BotIdentityAvatar } from '../../components/common/BotIdentityAvatar';
import {
  memberIdentity,
  profileIdentity,
} from '../../components/common/bot-avatar/product-state';
import { useAgentProfilesStore } from '../../stores/agent-profiles';
import { getAgentProfileDisplayName } from '../../utils/agent-product';
import { MessageDetailsSheet } from '../../components/chat/MessageDetailsSheet';
import { api } from '../../api/client';
import { showToast } from '../../utils/toast';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../../components/ui/dropdown-menu';

export function GroupConversationMessage({
  message,
  snapshot,
  actor,
  grouped,
  verified,
  children,
}: {
  message: BotGroupMessage;
  snapshot: BotGroupSnapshot;
  actor?: string;
  grouped: boolean;
  verified: boolean;
  children: ReactNode;
}) {
  const [details, setDetails] = useState(false);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [feedbackScore, setFeedbackScore] = useState<-1 | 1 | null>(null);
  const [copied, setCopied] = useState(false);
  const actions = useRef<HTMLButtonElement>(null);
  const author =
    message.author_kind === 'user' && message.author_id === actor
      ? '你'
      : message.author_kind === 'user'
        ? message.author_name
        : getAgentProfileDisplayName(message.author_name);
  const member = snapshot.members.find(
    (m) => m.kind === 'bot' && m.subject_id === message.author_id,
  );
  // A group snapshot can lag behind a Dot's latest avatar; the profile list is
  // refreshed with every avatar change, so it wins over the snapshot member.
  const profile = useAgentProfilesStore((s) =>
    s.profiles.find((candidate) => candidate.id === message.author_id),
  );
  const botIdentity = profile
    ? profileIdentity(profile)
    : member
      ? memberIdentity(member)
      : { profile_id: message.author_id, name: message.author_name };
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = message.content;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  const sendFeedback = async (score: -1 | 1) => {
    if (savingFeedback) return;
    setSavingFeedback(true);
    try {
      const target = `/api/bot-groups/${encodeURIComponent(snapshot.group.id)}/messages/${encodeURIComponent(message.id)}/feedback`;
      const current = await api.get<{ feedback: { version: number } | null }>(
        target,
      );
      await api.put(target, {
        score,
        expectedVersion: current.feedback?.version ?? 0,
        requestId: crypto.randomUUID(),
      });
      setFeedbackScore(score);
      showToast('反馈已保存');
    } catch {
      showToast('反馈未保存', '请稍后重试。');
    } finally {
      setSavingFeedback(false);
    }
  };
  const isBot = message.author_kind === 'bot';
  const menuTrigger = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          ref={actions}
          type="button"
          className={
            isBot
              ? 'inline-flex h-8 items-center justify-center rounded-md px-2 text-muted-foreground hover:bg-foreground/5 hover:text-foreground transition-colors cursor-pointer'
              : 'product-icon-action ml-auto'
          }
          aria-label="消息菜单"
          title="更多"
        >
          <Ellipsis size={16} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={isBot ? 'start' : 'end'}
        onCloseAutoFocus={(event) => {
          if (details) event.preventDefault();
        }}
      >
        <DropdownMenuItem
          className="min-h-11"
          onSelect={() => setDetails(true)}
        >
          消息详情
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <article
      data-message-id={message.id}
      data-seq={message.seq}
      data-grouped={grouped}
      className={`group-message ${
        isBot ? 'w-full border-b border-border/75 pb-4 mb-2' : ''
      }`}
      data-author-kind={message.author_kind}
      data-self={message.author_kind === 'user' && message.author_id === actor}
    >
      <div className="flex min-h-11 items-center justify-between gap-2 text-xs text-muted-foreground">
        {!grouped ? (
          <span className="inline-flex min-w-0 flex-1 items-center gap-2">
            {isBot && (
              <Link
                to={'/bots?profile=' + encodeURIComponent(message.author_id)}
                aria-label={'打开 ' + message.author_name + ' 的聊天'}
                className="inline-flex size-11 shrink-0 items-center justify-center"
              >
                <BotIdentityAvatar
                  bot={botIdentity}
                  state={
                    verified &&
                    snapshot.discussion?.run?.status === 'running' &&
                    snapshot.discussion.run.current_speaker_profile_id ===
                      message.author_id
                      ? 'thinking'
                      : 'idle'
                  }
                  size="lg"
                />
              </Link>
            )}
            <span className="font-semibold text-foreground/85">{author}</span>
            {isBot && (
              <span className="h-px flex-1 bg-border/65" aria-hidden="true" />
            )}
          </span>
        ) : (
          <span className="sr-only">{author}</span>
        )}
        {!isBot && menuTrigger}
      </div>
      {children}
      {isBot && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <button
            type="button"
            disabled={savingFeedback}
            onClick={() => void sendFeedback(1)}
            aria-label="有帮助"
            title="有帮助"
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 transition-colors disabled:opacity-50 cursor-pointer ${
              feedbackScore === 1
                ? 'bg-brand-50 text-primary font-medium dark:bg-brand-950/60'
                : 'hover:bg-foreground/5 hover:text-foreground'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            <span>有帮助</span>
          </button>
          <button
            type="button"
            disabled={savingFeedback}
            onClick={() => void sendFeedback(-1)}
            aria-label="没帮助"
            title="没帮助"
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 transition-colors disabled:opacity-50 cursor-pointer ${
              feedbackScore === -1
                ? 'bg-destructive/10 text-destructive font-medium'
                : 'hover:bg-foreground/5 hover:text-foreground'
            }`}
          >
            <ThumbsDown className="h-3.5 w-3.5" />
            <span>没帮助</span>
          </button>
          <span
            className="mx-0.5 h-3.5 w-px bg-border/70"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="复制消息"
            title="复制"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-muted-foreground hover:bg-foreground/5 hover:text-foreground transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-primary" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          {menuTrigger}
        </div>
      )}
      <MessageDetailsSheet
        open={details}
        onOpenChange={setDetails}
        returnFocus={actions}
        message={{
          id: message.id,
          author: message.author_name,
          timestamp: message.created_at,
          source: message.source,
          sequence: message.seq,
        }}
      />
    </article>
  );
}
