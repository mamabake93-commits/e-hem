import React from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { LencanaSekolah, LencanaTS25 } from './OfficialCrests';

interface DieCutCrestStickerProps {
  type: 'school' | 'ts25';
  size?: number;
  tilt?: number;
  className?: string;
}

export const DieCutCrestSticker: React.FC<DieCutCrestStickerProps> = ({
  type,
  size = 58,
  tilt = -2,
  className = '',
}) => {
  return (
    <div
      className={`no-print die-cut-sticker ${type === 'ts25' ? 'die-cut-sticker-round' : ''} p-1.5 select-none ${className}`}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {type === 'school' ? (
        <LencanaSekolah size={size} />
      ) : (
        <LencanaTS25 size={size} />
      )}
    </div>
  );
};

export type StickerVariant = 'green' | 'red' | 'gold' | 'blue' | 'teal';
export type StickerIconName =
  | 'calendar'
  | 'report'
  | 'students'
  | 'settings'
  | 'award'
  | 'book'
  | 'wallet';

interface DieCutIconStickerProps {
  variant: StickerVariant;
  icon: StickerIconName;
  label?: string;
  size?: 'sm' | 'md';
  tilt?: number;
  className?: string;
}

const VARIANT_BG: Record<StickerVariant, string> = {
  green: 'bg-gradient-to-br from-emerald-600 to-emerald-800 text-white',
  red: 'bg-gradient-to-br from-red-600 to-red-800 text-white',
  gold: 'bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950',
  blue: 'bg-gradient-to-br from-blue-600 to-blue-800 text-white',
  teal: 'bg-gradient-to-br from-teal-600 to-teal-800 text-white',
};

const ICON_MAP: Record<StickerIconName, React.ComponentType<{ className?: string }>> = {
  calendar: CalendarCheck,
  report: ClipboardList,
  students: Users,
  settings: ShieldCheck,
  award: Award,
  book: BookOpen,
  wallet: Wallet,
};

export const DieCutIconSticker: React.FC<DieCutIconStickerProps> = ({
  variant,
  icon,
  label,
  size = 'md',
  tilt = -2,
  className = '',
}) => {
  const Icon = ICON_MAP[icon];
  const dims =
    size === 'sm'
      ? label
        ? 'px-2.5 py-1.5 gap-1.5 text-xs'
        : 'w-11 h-11'
      : label
      ? 'px-3.5 py-2 gap-2 text-xs'
      : 'w-13 h-13';

  return (
    <div
      className={`no-print die-cut-sticker ${VARIANT_BG[variant]} font-semibold tracking-tight select-none shrink-0 ${dims} ${className}`}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      <Icon className={size === 'sm' ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
      {label && <span className="whitespace-nowrap pr-2">{label}</span>}
    </div>
  );
};
