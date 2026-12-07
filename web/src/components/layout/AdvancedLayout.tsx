import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, Bug } from 'lucide-react';
import { advancedNavItems } from './nav-items';
import { useBillingStore } from '../../stores/billing';
import { useGoalsAvailability } from '../../stores/goals';
import { BugReportDialog } from '../common/BugReportDialog';

export function isAdvancedRoutePath(pathname: string): boolean {
  return (
    pathname.startsWith('/agent-profiles') ||
    pathname.startsWith('/capabilities') ||
    pathname.startsWith('/memory') ||
    pathname.startsWith('/tasks') ||
    pathname.startsWith('/usage') ||
    pathname.startsWith('/billing')
  );
}

export function AdvancedLayout() {
  const location = useLocation();
  const billing = useBillingStore((state) => state.billingEnabled);
  const goals = useGoalsAvailability((state) => state.enabled);
  const [reportOpen, setReportOpen] = useState(false);

  const items = advancedNavItems(billing, goals);
  const isItemActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <div
      data-advanced-layout="true"
      className="min-h-full bg-background min-[1101px]:flex min-[1101px]:items-start"
    >
      {/* Mobile / tablet compact top navigation strip */}
      <div className="min-[1101px]:hidden sticky top-0 z-10 border-b border-border bg-background/95 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <Link
            to="/chat"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            返回对话
          </Link>
          {items.map(({ path, icon: Icon, label }) => {
            const active = isItemActive(path);
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? 'bg-brand-50 font-medium text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="size-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Desktop secondary sidebar — matches SettingsNav */}
      <nav
        aria-label="高级功能目录"
        className="hidden w-56 shrink-0 border-r border-border bg-surface/65 px-3 py-5 min-[1101px]:sticky min-[1101px]:top-0 min-[1101px]:block min-[1101px]:h-dvh min-[1101px]:self-start min-[1101px]:overflow-y-auto"
      >
        <Link
          to="/chat"
          className="mb-4 flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-xs transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          返回对话
        </Link>

        <div className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          高级功能
        </div>
        <div className="space-y-1">
          {items.map(({ path, icon: Icon, label }) => {
            const active = isItemActive(path);
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? 'page' : undefined}
                data-guide-anchor={
                  path === '/memory'
                    ? 'nav-memory'
                    : path === '/tasks'
                      ? 'nav-tasks'
                      : undefined
                }
                className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'bg-brand-50 font-medium text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="size-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Bug className="size-4 shrink-0" />
            <span>报告问题</span>
          </button>
        </div>
      </nav>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>

      <BugReportDialog open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}
