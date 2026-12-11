import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  icon: LucideIcon;
  subtext?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  change,
  isPositive = true,
  icon: Icon,
  subtext,
}) => {
  return (
    <div className="atelier-panel p-5 rounded-2xl hover:border-[#BC6C4C]/30 hover:-translate-y-0.5 transition-all duration-300 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
          {label}
        </span>
        <div className="w-8 h-8 rounded-xl bg-[#EADBC8]/70 border border-[#D4A373]/35 flex items-center justify-center text-[#BC6C4C]">
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-3xl font-semibold text-[#573D32] tracking-tight tabular-nums">
            {value}
          </span>
          {change && (
            <span
              className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                isPositive
                  ? 'bg-[#344E41]/10 text-[#344E41] border border-[#344E41]/20'
                  : 'bg-[#B83B33]/10 text-[#9E2A22] border border-[#B83B33]/20'
              }`}
            >
              {change}
            </span>
          )}
        </div>
        {subtext && <p className="text-[11px] text-[#7C6255]/90 mt-1.5">{subtext}</p>}
      </div>
    </div>
  );
};
