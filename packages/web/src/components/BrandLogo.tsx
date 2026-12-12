import React from 'react';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, className }) => {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm"
        aria-hidden={!compact || undefined}
        role={compact ? 'img' : undefined}
      >
        <title>PadAI (படை) Logo</title>
        <desc>Stylized Tamil letter Pa (ப) housing three AI squad agent nodes.</desc>
        <rect width="64" height="64" rx="16" fill="#0F172A" />
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="15"
          stroke="#F59E0B"
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        <path
          d="M18 18V42C18 44.2091 19.7909 46 22 46H42C44.2091 46 46 44.2091 46 42V18"
          stroke="#F59E0B"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="26" r="3" fill="#FAFAFA" />
        <circle cx="38" cy="26" r="3" fill="#FAFAFA" />
        <circle cx="32" cy="35" r="3.5" fill="#F59E0B" />
      </svg>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight">
            <span className="text-text-primary">Pad</span>
            <span className="text-gold">AI</span>
          </span>
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-text-muted">
            படை • Agent Squad
          </span>
        </div>
      )}
    </div>
  );
};
