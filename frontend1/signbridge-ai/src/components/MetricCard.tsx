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
    <div className="atelier-panel p-5 rounded-2xl hover:border-[#D4A874]/30 transition-colors flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8]">
          {label}
        </span>
        <div className="w-8 h-8 rounded-full bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-[#D4A874]">
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-3xl font-semibold text-[#F5F4F0] tracking-tight">
            {value}
          </span>
          {change && (
            <span
              className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${
                isPositive
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                  : 'bg-red-500/10 text-red-400 border border-red-500/25'
              }`}
            >
              {change}
            </span>
          )}
        </div>
        {subtext && <p className="text-[11px] text-[#A19FA8]/80 mt-1.5">{subtext}</p>}
      </div>
    </div>
  );
};
