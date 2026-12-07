import { useState } from 'react';
import {
  Heart,
  Code2,
  Lightbulb,
  Bug,
  Sparkles,
} from 'lucide-react';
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

      <Section
        icon={Lightbulb}
        tone="amber"
        title="核心设计"
        desc="面向个人与专职小队的长期协同能力"
      >
        <p className="text-sm leading-6 text-muted-foreground">
          FanDot（米饭）以个人 AI 助手与专职 Dot
          团队为核心，融合持久记忆、跨天目标委托、例行巡检、动作级审批与多角色群聊协作。
        </p>
      </Section>

      <Section
        icon={Heart}
        tone="rose"
        title="设计哲学"
        desc="可信赖的长期个人智能体搭档"
      >
        <p className="text-sm leading-6 text-muted-foreground">
          对话优先、状态可核验、记忆可溯源——让个人智能体真正成为可信赖的长期搭档。
        </p>
      </Section>

      <BugReportDialog
        open={showBugReport}
        onClose={() => setShowBugReport(false)}
      />
    </div>
  );
}
