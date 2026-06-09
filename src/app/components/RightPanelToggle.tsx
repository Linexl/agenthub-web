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
        'inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors',
        'hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        open && 'bg-accent/70 text-foreground',
      )}
      aria-pressed={open}
      aria-label={label}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
