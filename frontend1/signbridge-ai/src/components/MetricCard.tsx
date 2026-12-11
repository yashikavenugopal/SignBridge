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
    <div className="atelier-panel p-5 rounded-2xl hover:border-[#BC6C4C]/40 transition-colors flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
          {label}
        </span>
        <div className="w-8 h-8 rounded-full bg-[#EADBC8]/70 border border-[#D4A373]/40 flex items-center justify-center text-[#BC6C4C]">
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-3xl font-semibold text-[#573D32] tracking-tight">
            {value}
          </span>
          {change && (
            <span
              className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
                isPositive
                  ? 'bg-[#3F6E51]/12 text-[#3F6E51] border border-[#3F6E51]/25'
                  : 'bg-[#B83B33]/12 text-[#9E2A22] border border-[#B83B33]/25'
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
