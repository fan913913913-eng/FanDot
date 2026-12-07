import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import { pendingInputRequest } from '../../utils/input-receipts';
import { useGuidedMissionStore } from '../../stores/guidedMission';

import type { DurableApproval as Approval } from './useDurableControl';

function extractArtifactSummary(
  content: string,
  index: number,
): { title: string; preview: string } {
  const lines = content
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s+/, '')
        .replace(/^\s*[-*+]\s+/, '')
        .replace(/^\s*\d+[.)、]\s+/, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim(),
    )
    .filter((line) => line.length > 0 && !/^[-=_*]{3,}$/.test(line));
  const rawTitle = lines[0] || `阶段成果 #${index + 1}`;
  const title =
    rawTitle.length > 32 ? `${rawTitle.slice(0, 32).trimEnd()}…` : rawTitle;
  const rawPreview = lines[1] || '';
  const preview =
    rawPreview.length > 52
      ? `${rawPreview.slice(0, 52).trimEnd()}…`
      : rawPreview;
  return { title, preview };
}

/** Exact intent is displayed from an authenticated server snapshot, never a stream guess. */
export function DurableApprovals({
  jid,
  sessionId,
  rows,
  refresh,
  inline = false,
}: {
  jid: string;
  sessionId: string;
  rows: Approval[];
  refresh: () => Promise<void>;
  inline?: boolean;
}) {
  const owner = useAuthStore((state) => state.user?.id);
  const generation = useRef(0);
  const [error, setError] = useState('');
  const [deciding, setDeciding] = useState<{
    id: string;
    decision: 'approve' | 'deny';
  } | null>(null);
  const [artifact, setArtifact] = useState('');
  const [openArtifactId, setOpenArtifactId] = useState<string | null>(null);
  const [loadingArtifactId, setLoadingArtifactId] = useState<string | null>(
    null,
  );
  const [completedExpanded, setCompletedExpanded] = useState(true);
  const scope = `/api/groups/${encodeURIComponent(jid)}/sessions/${encodeURIComponent(sessionId)}`;
  useEffect(() => {
    generation.current++;
    setError('');
    setArtifact('');
    setOpenArtifactId(null);
    setLoadingArtifactId(null);
    setDeciding(null);
    return () => {
      generation.current++;
    };
  }, [scope, owner]);
  useEffect(() => {
    if (!rows.length) {
      setArtifact('');
      setOpenArtifactId(null);
    }
  }, [rows.length]);
  const busy = deciding !== null;
  const decide = async (row: Approval, decision: 'approve' | 'deny') => {
    if (!owner || busy) return;
    const ticket = generation.current;
    setDeciding({ id: row.id, decision });
    try {
      const payload = {
        approvalId: row.id,
        parametersDigest: row.parameters_digest,
        decision,
      };
      const receipt = await pendingInputRequest(owner, {
        kind: 'approval',
        ...payload,
      });
      await api.post(`${scope}/approvals/${encodeURIComponent(row.id)}`, {
        ...payload,
        requestId: receipt.requestId,
      });
      receipt.acknowledge();
      if (decision === 'approve') {
        toast.success('已批准该项成果，Dot 将继续完成本轮回复');
        useGuidedMissionStore.getState().notifyGoalEvent('approved');
      } else {
        toast.info('已拒绝该项成果，不会执行写入');
      }
      await refresh();
      if (generation.current === ticket) setError('');
    } catch {
      if (generation.current === ticket) {
        const message = '未确认审批结果；原回执已保留，请刷新状态后重试。';
        setError(message);
        toast.error(message);
      }
    } finally {
      if (generation.current === ticket) setDeciding(null);
    }
  };
  const pending = rows.filter((row) => row.state === 'pending');
  const uncertain = rows.filter((row) => row.state === 'uncertain');
  const completed = rows.filter((row) => row.state === 'completed');
  if (!pending.length && !uncertain.length && !completed.length && !error)
    return null;
  return (
    <section
      aria-label="持久执行审批"
      className={
        inline
          ? 'max-h-[45dvh] shrink-0 space-y-2.5 overflow-y-auto'
          : 'max-h-[45dvh] shrink-0 space-y-2.5 overflow-y-auto border-b p-3'
      }
    >
      {error && (
        <p
          role="status"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {uncertain.map((row) => (
        <p
          key={row.id}
          role="status"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm"
        >
          产物 {row.id.slice(0, 8)} 状态不确定，需要人工核对；不会自动覆盖。
        </p>
      ))}
      {pending.map((row, idx) => {
        const summary = extractArtifactSummary(row.content, idx);
        const isApproving =
          deciding?.id === row.id && deciding.decision === 'approve';
        const isDenying =
          deciding?.id === row.id && deciding.decision === 'deny';
        return (
          <article
            key={row.id}
            className="overflow-hidden rounded-xl border border-border border-t-[3px] border-t-amber-500/85 bg-card shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface/75 px-3.5 py-2.5">
              <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                  aria-hidden="true"
                />
                <span className="truncate">等待批准：{summary.title}</span>
              </h3>
              <span
                className="shrink-0 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground"
                title={`完整校验摘要：${row.content_digest}`}
              >
                核验码 {row.content_digest.slice(0, 8)}
              </span>
            </div>
            <div className="space-y-2.5 p-3.5">
              <pre className="max-h-44 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
                {row.content}
              </pre>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-guide-anchor={idx === 0 ? 'durable-approve-button' : undefined}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
                  disabled={busy || !!error}
                  onClick={() => void decide(row, 'approve')}
                >
                  {isApproving ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>正在批准…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="size-3.5" />
                      <span>批准此产物</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover disabled:opacity-50"
                  disabled={busy || !!error}
                  onClick={() => void decide(row, 'deny')}
                >
                  {isDenying ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>正在拒绝…</span>
                    </>
                  ) : (
                    <span>拒绝</span>
                  )}
                </button>
                <span className="ml-auto text-[11px] text-muted-foreground">
                  仅保存本份阶段成果，不覆盖现有工作区文件
                </span>
              </div>
            </div>
          </article>
        );
      })}
      {completed.length > 0 && (
        <div className="space-y-2 rounded-xl border border-border bg-card p-3 shadow-card">
          <button
            type="button"
            onClick={() => setCompletedExpanded((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1 py-0.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={completedExpanded}
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>已批准成果（{completed.length} 份）</span>
            </span>
            {completedExpanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>
          {completedExpanded && (
            <div className="space-y-1.5">
              {completed.map((row, idx) => {
                const summary = extractArtifactSummary(row.content, idx);
                const isOpen = openArtifactId === row.id && !!artifact;
                const isLoading = loadingArtifactId === row.id;
                return (
                  <div
                    key={row.id}
                    className={`overflow-hidden rounded-lg border transition-colors ${
                      isOpen
                        ? 'border-primary/40 bg-brand-50/35 dark:bg-brand-700/10'
                        : 'border-border bg-card'
                    }`}
                  >
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-start justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-surface-hover"
                      aria-expanded={isOpen}
                      onClick={() => {
                        if (isOpen) {
                          setOpenArtifactId(null);
                          setArtifact('');
                          return;
                        }
                        const ticket = generation.current;
                        setLoadingArtifactId(row.id);
                        void api
                          .get<{ artifact: { content: string } }>(
                            `${scope}/artifacts/${row.id}`,
                          )
                          .then((result) => {
                            if (generation.current === ticket) {
                              setOpenArtifactId(row.id);
                              setArtifact(result.artifact.content);
                            }
                          })
                          .catch(() => {
                            if (generation.current === ticket) {
                              const message =
                                '无法核对产物，可能需要人工对账。';
                              setError(message);
                              toast.error(message);
                            }
                          })
                          .finally(() => {
                            if (generation.current === ticket) {
                              setLoadingArtifactId(null);
                            }
                          });
                      }}
                    >
                      <span className="flex min-w-0 flex-1 items-start gap-2">
                        <FileText className="mt-0.5 size-3.5 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-foreground">
                            #{idx + 1} · {summary.title}
                          </span>
                          {summary.preview && (
                            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                              {summary.preview}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        {isLoading ? (
                          <Loader2 className="size-3.5 animate-spin text-primary" />
                        ) : isOpen ? (
                          <>
                            <span>收起</span>
                            <ChevronUp className="size-3.5" />
                          </>
                        ) : (
                          <>
                            <span>查看</span>
                            <ChevronDown className="size-3.5" />
                          </>
                        )}
                      </span>
                    </button>
                    {isOpen && (
                      <pre
                        aria-label="已核对产物内容"
                        className="max-h-52 overflow-auto border-t border-border/70 bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
                      >
                        {artifact}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
