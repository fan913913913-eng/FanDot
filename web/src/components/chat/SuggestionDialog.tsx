import { useState } from 'react';
import { Heart, Loader2, MessageSquarePlus, Send } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api } from '../../api/client';

export function SuggestionEntryCard() {
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (trimmed.length < 1) {
      toast.error('请写下您的建议或感受');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/api/suggestions', {
        category: 'general',
        content: trimmed,
        contact: '',
      });
      toast.success(
        '小范收到啦！谢谢您愿意花时间写下这些，小范会认真读完，努力把不足的地方改好。',
      );
      setContent('');
      setOpen(false);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : '提交没有成功，请稍后再试一次';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl border border-amber-200/75 bg-amber-50/45 px-4 py-3.5 dark:border-amber-900/50 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100/80 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
            <Heart className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-foreground">
              聊聊您对米饭的真实感受
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
              用起来哪里不顺手、缺了什么期待的功能，或只是一句吐槽，谢谢您留下的每一句话，小范都会认真看、持续打磨。
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300/80 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 shadow-xs transition-colors hover:bg-amber-50 dark:border-amber-800 dark:bg-card dark:text-amber-200 dark:hover:bg-amber-950/40 cursor-pointer"
        >
          <MessageSquarePlus className="size-3.5" />
          <span>写下建议</span>
        </button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Heart className="size-4 text-amber-600 dark:text-amber-400" />
                谢谢您愿意给米饭提建议
              </DialogTitle>
              <DialogDescription className="text-xs leading-5.5 text-muted-foreground">
                无论是一个小小的不舒服，还是小范没考虑周全的细节，都请放心留在这里，欢迎随时吐槽。每一条小范都会认真看并持续优化，谢谢您的每一份反馈。您可以聊聊：体验改进
                / 想要的新功能 / 遇到的问题 / 随便聊聊......
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="suggestion-content"
                  className="text-xs font-medium text-foreground"
                >
                  您的建议或感受
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {content.length} / 2000
                </span>
              </div>
              <textarea
                id="suggestion-content"
                rows={5}
                maxLength={2000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="不用讲究格式，想到什么直接写就好"
                className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-6 text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <DialogFooter className="gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                先不写了
              </Button>
              <Button
                type="submit"
                disabled={submitting || content.trim().length < 1}
              >
                {submitting ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Send className="mr-1.5 size-3.5" />
                )}
                提交建议
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
