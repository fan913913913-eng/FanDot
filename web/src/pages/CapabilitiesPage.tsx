import { Navigate, useParams } from 'react-router-dom';

import { SkillsPage } from './SkillsPage';

export function CapabilitiesPage() {
  const { section } = useParams<{ section?: string }>();
  if (section !== 'skills') return <Navigate to="/capabilities/skills" replace />;

  return (
    <div className="product-advanced-page min-h-full bg-background">
      <div className="border-b border-border/70 bg-muted/30 px-4 py-3 lg:px-6">
        <div className="mx-auto max-w-7xl">
          <span className="text-sm font-medium text-foreground">能力库</span>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            找新技能？点「安装技能」→「搜索市场」，输入关键词（如 pdf）搜索 skills.sh。
            安装后，到具体智能体的“能力配置”中选择要启用的技能。
          </p>
        </div>
      </div>
      <SkillsPage />
    </div>
  );
}
