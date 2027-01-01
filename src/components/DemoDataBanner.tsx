import { Info } from 'lucide-react';
import { DEMO_DATA_LABEL } from '../utils/demoWorkspace';

interface Props {
  detail?: string;
  compact?: boolean;
  className?: string;
}

export function DemoDataBanner({ detail, compact = false, className = '' }: Props) {
  return (
    <div
      role="note"
      data-testid="demo-data-banner"
      className={`rounded-xl border border-[#D8B491] bg-[#FDF6EF] text-[#6B421D] dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-200 flex items-start gap-2.5 ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3 text-xs sm:text-[13px]'
      } ${className}`}
    >
      <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#8A562B] dark:text-amber-300" />
      <div className="space-y-0.5 leading-relaxed">
        <div className="font-mono font-semibold tracking-[0.02em] text-[#5C3616] dark:text-amber-100">
          {DEMO_DATA_LABEL}
        </div>
        {detail && (
          <p className="text-[11px] sm:text-xs text-[#6B421D] dark:text-amber-200/90">
            {detail}
          </p>
        )}
      </div>
    </div>
  );
}
