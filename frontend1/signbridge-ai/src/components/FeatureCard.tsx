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
    purple: 'text-[#BC6C4C] bg-[#BC6C4C]/[0.09] border-[#BC6C4C]/20',
    blue: 'text-[#8C5A3C] bg-[#D4A373]/20 border-[#D4A373]/35',
    cyan: 'text-[#8C5A3C] bg-[#D4A373]/20 border-[#D4A373]/35',
    red: 'text-[#9E2A22] bg-[#B83B33]/[0.09] border-[#B83B33]/20',
    emerald: 'text-[#344E41] bg-[#344E41]/[0.09] border-[#344E41]/20',
  };

  const borderHoverMap = {
    purple: 'hover:border-[#BC6C4C]/35',
    blue: 'hover:border-[#D4A373]/60',
    cyan: 'hover:border-[#D4A373]/60',
    red: 'hover:border-[#B83B33]/35',
    emerald: 'hover:border-[#344E41]/35',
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
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] px-2.5 py-1 rounded-full bg-[#EADBC8]/65 text-[#7C6255] border border-[#573D32]/[0.08]">
              {badge}
            </span>
          )}
        </div>

        <div>
          <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
            {title}
          </h3>
          <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed mt-2">
            {description}
          </p>
        </div>
      </div>

      {actionText && (
        <div className="pt-5 mt-5 border-t border-[#573D32]/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C]">
          <span>{actionText}</span>
          <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      )}
    </button>
  );
};
