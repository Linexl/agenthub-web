import { AGENTS } from '../agenthub';

type BaseAgentLogoProps = {
  agentId: string;
  className?: string;
  iconClassName?: string;
};

const logoAssets = import.meta.glob('../assets/base-agent-logos/*.{svg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const assetLogos = Object.entries(logoAssets).reduce<Record<string, string>>((logos, [path, url]) => {
  const match = path.match(/\/(codex|claude|opencode)\.(svg|png|webp)$/);
  if (!match) return logos;
  logos[match[1]] ||= url;
  return logos;
}, {});

export function BaseAgentLogo({
  agentId,
  className = 'h-8 w-8 rounded-lg',
  iconClassName = 'h-full w-full',
}: BaseAgentLogoProps) {
  const label = AGENTS.find((agent) => agent.id === agentId)?.name || agentId;
  const assetLogo = assetLogos[agentId];

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-background ${className}`}
      title={label}
      aria-label={label}
    >
      {assetLogo ? (
        <img src={assetLogo} alt="" className="h-full w-full object-cover" />
      ) : agentId === 'claude' ? (
        <ClaudeMark className={iconClassName} />
      ) : agentId === 'opencode' ? (
        <OpenCodeMark className={iconClassName} />
      ) : (
        <CodexMark className={iconClassName} />
      )}
    </div>
  );
}

function CodexMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" fill="#111827" />
      <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeWidth="2.7">
        <path d="M16 5.3c3.5 0 6.2 1.7 7.9 4.4" />
        <path d="M25.3 12.5c1.7 3 1.5 6.3-.2 9" />
        <path d="M21.9 24.8c-1.8 2.7-4.8 4-8 3.7" />
        <path d="M10.9 27.1c-3.2-.9-5.6-3.4-6.4-6.6" />
        <path d="M4.3 16.6c-.4-3.3.8-6.2 3.3-8.2" />
        <path d="M10.1 5.8c2.7-1.9 5.9-2.1 8.8-.9" />
      </g>
      <circle cx="16" cy="16" r="3.7" fill="#ffffff" opacity=".92" />
    </svg>
  );
}

function ClaudeMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" fill="#f4efe7" />
      <g fill="#d97745">
        <path d="M15.8 3.6 18.6 12l8.4-2.4-6.2 6.3 6.4 5.8-8.6-2.2-2.6 8.8-2.6-8.8-8.6 2.2 6.4-5.8-6.2-6.3 8.4 2.4 2.4-8.4Z" />
        <circle cx="16" cy="16" r="3" fill="#9a4f2f" opacity=".72" />
      </g>
    </svg>
  );
}

function OpenCodeMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" fill="#0f172a" />
      <path
        d="M13.3 8.5 5.8 16l7.5 7.5M18.7 8.5l7.5 7.5-7.5 7.5"
        fill="none"
        stroke="#38bdf8"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3.1"
      />
      <path d="m18.2 6.4-4.4 19.2" stroke="#a3e635" strokeLinecap="round" strokeWidth="2.7" />
    </svg>
  );
}
