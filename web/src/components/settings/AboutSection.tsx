import { useState } from 'react';
import { Code2, Bug, Sparkles } from 'lucide-react';
import { BugReportDialog } from '@/components/common/BugReportDialog';
import { Button } from '@/components/ui/button';
import { SettingsCard as Section } from './SettingsCard';

export function AboutSection() {
  const [showBugReport, setShowBugReport] = useState(false);

  return (
    <div className="space-y-5">
      <Section
        icon={Sparkles}
        tone="teal"
        title="FanDot（米饭）"
        desc="小范的个人 AI 助手与多智能体协作工作台"
        action={
          <span className="rounded-full border border-teal-200/80 bg-teal-50 px-2.5 py-0.5 font-mono text-xs font-medium text-teal-700 dark:border-teal-800/60 dark:bg-teal-950/50 dark:text-teal-300">
            v1.0.0
          </span>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-background px-3.5 py-2.5">
            <Code2 className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="text-sm text-foreground">维护者：小范</span>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border bg-background px-3.5 py-2.5">
            <Sparkles className="size-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span className="text-sm text-foreground">
              默认主助手：米饭（FanDot）
            </span>
          </div>
        </div>
        <div className="pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowBugReport(true)}
          >
            <Bug className="size-3.5" />
            报告问题
          </Button>
        </div>
      </Section>

      <BugReportDialog
        open={showBugReport}
        onClose={() => setShowBugReport(false)}
      />
    </div>
  );
}
