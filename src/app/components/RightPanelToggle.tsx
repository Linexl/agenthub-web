import { PanelRightClose, PanelRightOpen } from 'lucide-react';

type RightPanelToggleProps = {
  open: boolean;
  onToggle: () => void;
};

export function RightPanelToggle({ open, onToggle }: RightPanelToggleProps) {
  const Icon = open ? PanelRightClose : PanelRightOpen;

  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={open ? '隐藏右侧边栏' : '显示右侧边栏'}
      title={open ? '隐藏右侧边栏' : '显示右侧边栏'}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}
