import React from 'react';
import { motion } from 'motion/react';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Lightweight viewport-aware editorial reveal wrapper.
 * Automatically respects user reduced-motion preferences via root MotionConfig.
 */
export const Reveal: React.FC<RevealProps> = ({
  children,
  className = '',
  delay = 0,
  y = 18,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Subtle route entry transition that does not interfere with media/camera hooks.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  children,
  className = '',
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface SectionEyebrowProps {
  index?: string;
  label: string;
  light?: boolean;
}

/**
 * Editorial numbered eyebrow marker inspired by architectural monographs.
 */
export const SectionEyebrow: React.FC<SectionEyebrowProps> = ({
  index,
  label,
  light = false,
}) => {
  return (
    <div className="inline-flex items-center gap-3">
      {index && (
        <span
          className={`font-mono text-[11px] tracking-[0.2em] uppercase ${
            light ? 'text-[#8C6239]' : 'text-[#D4A874]'
          }`}
        >
          {index}
        </span>
      )}
      {index && (
        <span
          className={`h-px w-6 ${light ? 'bg-[#121215]/25' : 'bg-white/25'}`}
          aria-hidden="true"
        />
      )}
      <span
        className={`font-mono text-[11px] tracking-[0.22em] uppercase ${
          light ? 'text-[#121215]/75' : 'text-[#A19FA8]'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
