import React from 'react';
import { Home } from 'lucide-react';

interface BackToHomeButtonProps {
  onClick: () => void;
  label?: string;
  compact?: boolean;
  className?: string;
}

export const BackToHomeButton: React.FC<BackToHomeButtonProps> = ({
  onClick,
  label = 'Kembali ke Utama',
  compact = false,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`no-print inline-flex items-center justify-center gap-1.5 font-bold text-white bg-slate-900 hover:bg-slate-800 active:bg-slate-950 border-2 border-slate-900 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      compact
        ? 'h-8 px-2.5 text-[11px] rounded-lg'
        : 'h-9 px-3 text-xs rounded-xl'
    } ${className}`}
  >
    <Home className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
    <span>{label}</span>
  </button>
);
