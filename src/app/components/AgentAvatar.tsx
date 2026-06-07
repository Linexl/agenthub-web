import {
  Atom,
  Bot,
  Brain,
  Code,
  Cpu,
  FileText,
  FlaskConical,
  LucideIcon,
  MessagesSquare,
  Rocket,
  Sparkles,
  Target,
  Wrench,
} from 'lucide-react';
import type { CustomAgent } from '../types';

export const customAgentAvatarColors = [
  'from-blue-500 to-purple-600',
  'from-purple-500 to-pink-500',
  'from-emerald-500 to-teal-600',
  'from-orange-500 to-red-500',
  'from-indigo-500 to-blue-600',
  'from-cyan-500 to-blue-600',
  'from-rose-500 to-orange-500',
  'from-lime-500 to-emerald-600',
];

export const customAgentAvatarIcons: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'sparkles', label: '通用专家', icon: Sparkles },
  { id: 'brain', label: '推理分析', icon: Brain },
  { id: 'code', label: '代码工程', icon: Code },
  { id: 'bot', label: '自动助手', icon: Bot },
  { id: 'messages', label: '对话协作', icon: MessagesSquare },
  { id: 'target', label: '目标规划', icon: Target },
  { id: 'wrench', label: '工具执行', icon: Wrench },
  { id: 'file-text', label: '文档处理', icon: FileText },
  { id: 'flask', label: '实验研究', icon: FlaskConical },
  { id: 'cpu', label: '模型运行', icon: Cpu },
  { id: 'rocket', label: '快速交付', icon: Rocket },
  { id: 'atom', label: '知识探索', icon: Atom },
];

export function getCustomAgentAvatarIcon(iconId?: string) {
  return customAgentAvatarIcons.find((item) => item.id === iconId)?.icon || Sparkles;
}

export function CustomAgentAvatar({
  agent,
  className = 'h-8 w-8 rounded-lg',
  iconClassName = 'h-4 w-4 text-white',
}: {
  agent: Pick<CustomAgent, 'name' | 'avatarIcon' | 'avatarColor'>;
  className?: string;
  iconClassName?: string;
}) {
  const Icon = getCustomAgentAvatarIcon(agent.avatarIcon);
  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${agent.avatarColor || customAgentAvatarColors[0]} ${className}`}
      title={agent.name}
      aria-label={agent.name}
    >
      <Icon className={iconClassName} />
    </div>
  );
}
