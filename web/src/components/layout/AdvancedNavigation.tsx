import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bug, SlidersHorizontal } from 'lucide-react';
import { advancedNavItems } from './nav-items';
import { isAdvancedRoutePath } from './AdvancedLayout';
import { useBillingStore } from '../../stores/billing';
import { useGoalsAvailability } from '../../stores/goals';
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '../ui/sheet';
import { BugReportDialog } from '../common/BugReportDialog';

export function AdvancedNavigation({ mobile = false }: { mobile?: boolean }) {
  const location = useLocation();
  const billing = useBillingStore((state) => state.billingEnabled),
    goals = useGoalsAvailability((state) => state.enabled);
  const [open, setOpen] = useState(false),
    [report, setReport] = useState(false);

  const items = advancedNavItems(billing, goals);
  const defaultPath = items[0]?.path ?? '/agent-profiles';
  const active = isAdvancedRoutePath(location.pathname);

  if (!mobile) {
    return (
      <Link
        to={defaultPath}
        data-guide-anchor="nav-advanced"
        aria-label="高级功能"
        aria-current={active ? 'page' : undefined}
        className="product-nav-link"
      >
        <SlidersHorizontal size={18} />
        <span className="nav-label">高级功能</span>
      </Link>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
            aria-label="高级功能"
          >
            <SlidersHorizontal size={18} />
            <span>高级功能</span>
          </button>
        </SheetTrigger>
        <SheetContent side="bottom" className="px-5">
          <SheetHeader className="px-0">
            <SheetTitle>高级功能</SheetTitle>
            <SheetDescription>
              Dot 配置、技能与外部连接、记忆和用量。
            </SheetDescription>
          </SheetHeader>
          <nav aria-label="高级功能目录">
            {items.map(({ path, icon: Icon, label }) => (
              <Link
                key={path}
                to={path}
                onClick={() => setOpen(false)}
                className="product-nav-link"
              >
                <Icon />
                {label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setReport(true);
              }}
              className="product-nav-link"
            >
              <Bug />
              报告问题
            </button>
          </nav>
        </SheetContent>
      </Sheet>
      <BugReportDialog open={report} onClose={() => setReport(false)} />
    </>
  );
}
