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

export function AboutSection() {
  const [showBugReport, setShowBugReport] = useState(false);

  return (
    <div className="space-y-6">
      {/* 项目信息 */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-1">
          FanDot（米饭）
        </h2>
        <p className="text-sm text-muted-foreground">
          小范的个人 AI 助手与多智能体协作工作台
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          版本 1.0.0 · 个人定制版
        </p>
      </div>

      {/* 作者与反馈 */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Code2 className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-sm text-foreground">维护者：小范</span>
        </div>
        <div className="flex items-center gap-3">
          <Sparkles className="w-4 h-4 text-primary shrink-0" />
          <span className="text-sm text-muted-foreground">
            默认主助手：米饭（FanDot）
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Bug className="w-4 h-4 text-muted-foreground shrink-0" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowBugReport(true)}
          >
            <Bug className="w-3.5 h-3.5" />
            报告问题
          </Button>
        </div>
      </div>

      <BugReportDialog
        open={showBugReport}
        onClose={() => setShowBugReport(false)}
      />

      <hr className="border-border" />

      {/* 核心能力 */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          <h3 className="text-sm font-medium text-foreground">核心设计</h3>
        </div>
        <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
          <p>
            FanDot（米饭）以个人 AI 助手与专职 Dot 团队为核心，融合持久记忆、跨天目标委托、例行巡检、动作级审批与多角色群聊协作。
          </p>
        </div>
      </div>

      <hr className="border-border" />

      {/* 设计哲学 */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Heart className="w-4 h-4 text-rose-500" />
          <h3 className="text-sm font-medium text-foreground">设计哲学</h3>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          对话优先、状态可核验、记忆可溯源——让个人智能体真正成为可信赖的长期搭档。
        </p>
      </div>
    </div>
  );
}
