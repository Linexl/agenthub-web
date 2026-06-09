import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { cn } from './ui/utils';

type RightPanelToggleProps = {
  open: boolean;
  onToggle: () => void;
};

export function RightPanelToggle({ open, onToggle }: RightPanelToggleProps) {
  const Icon = open ? PanelRightClose : PanelRightOpen;
  const label = open ? '收起工作区' : '展开工作区';

  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'group inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 text-sm font-medium shadow-sm outline-none transition-all duration-200',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        open
          ? 'border-border bg-muted/70 text-foreground hover:border-border/80 hover:bg-accent'
          : 'border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-300 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/70',
      )}
      aria-pressed={open}
      aria-label={label}
      title={label}
    >
      <span
        className={cn(
          'flex h-5 w-5 items-center justify-center rounded-md transition-colors',
          open ? 'bg-background text-muted-foreground group-hover:text-foreground' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300',
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
