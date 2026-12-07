import type { LucideIcon } from 'lucide-react';

export type SettingsCardTone = 'teal' | 'blue' | 'violet' | 'amber' | 'rose';

const TONE_ICON_STYLES: Record<SettingsCardTone, string> = {
  teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
};

export function SettingsCard({
  icon: Icon,
  title,
  desc,
  tone = 'teal',
  action,
  children,
}: {
  icon: LucideIcon;
  title: string;
  desc?: string;
  tone?: SettingsCardTone;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="settings-section">
      <div className="settings-section-heading">
        <div
          className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${TONE_ICON_STYLES[tone]}`}
        >
          <Icon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold leading-5 text-foreground">
            {title}
          </h3>
          {desc && (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {desc}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="settings-section-content space-y-4">{children}</div>
    </section>
  );
}
