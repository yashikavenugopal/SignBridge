import React from 'react';
import { LucideIcon, ArrowUpRight } from 'lucide-react';

interface FeatureCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  badge?: string;
  glowColor?: 'purple' | 'blue' | 'cyan' | 'red' | 'emerald';
  actionText?: string;
  onClick?: () => void;
}

export const FeatureCard: React.FC<FeatureCardProps> = ({
  icon: Icon,
  title,
  description,
  badge,
  glowColor = 'purple',
  actionText,
  onClick,
}) => {
  const accentMap = {
    purple: 'text-[#D4A874] bg-[#D4A874]/10 border-[#D4A874]/30',
    blue: 'text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/30',
    cyan: 'text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/30',
    red: 'text-red-400 bg-red-500/10 border-red-500/30',
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  };

  const borderHoverMap = {
    purple: 'hover:border-[#D4A874]/45',
    blue: 'hover:border-[#38BDF8]/45',
    cyan: 'hover:border-[#38BDF8]/45',
    red: 'hover:border-red-500/50',
    emerald: 'hover:border-emerald-400/45',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`atelier-card text-left w-full p-6 rounded-2xl cursor-pointer flex flex-col justify-between group relative overflow-hidden ${borderHoverMap[glowColor]}`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center border ${accentMap[glowColor]} transition-transform duration-300 group-hover:scale-105`}
          >
            <Icon className="w-5 h-5" />
          </div>
          {badge && (
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] px-2.5 py-1 rounded-full bg-white/[0.04] text-[#A19FA8] border border-white/[0.08]">
              {badge}
            </span>
          )}
        </div>

        <div>
          <h3 className="font-display text-lg font-semibold text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#A19FA8] leading-relaxed mt-2">
            {description}
          </p>
        </div>
      </div>

      {actionText && (
        <div className="pt-5 mt-5 border-t border-white/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4A874]">
          <span>{actionText}</span>
          <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      )}
    </button>
  );
};
