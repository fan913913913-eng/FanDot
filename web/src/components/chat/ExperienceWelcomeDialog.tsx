import { MousePointerClick, X } from 'lucide-react';

export function ExperienceCardCallout({
  visible,
  onDismiss,
}: {
  visible: boolean;
  onDismiss: () => void;
}) {
  if (!visible) return null;
  return (
    <div
      role="dialog"
      aria-label="体验卡片引导提示"
      className="landing-guest-callout relative rounded-xl border border-primary/35 bg-gradient-to-r from-brand-50 via-background to-amber-50/60 dark:from-brand-50/90 dark:via-surface dark:to-amber-950/30 px-3 py-2 shadow-md"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label="关闭提示"
        className="absolute top-1.5 right-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-hover hover:text-foreground cursor-pointer"
      >
        <X className="size-3.5" />
      </button>
      <div className="flex items-center gap-2.5 pr-6 text-left">
        <div className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <MousePointerClick className="size-4" />
        </div>
        <div className="text-sm font-bold leading-snug text-primary">
          试试点击下方任意一张体验卡片，跟着提示动手操作
        </div>
      </div>
      <div
        aria-hidden="true"
        className="absolute -bottom-1.5 left-12 h-3 w-3 rotate-45 border-r border-b border-primary/35 bg-background dark:bg-surface"
      />
    </div>
  );
}
