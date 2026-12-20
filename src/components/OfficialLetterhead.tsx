import React from 'react';
import { SCHOOL_INFO } from '../types';
import { LencanaSekolah, LencanaTS25 } from './OfficialCrests';

interface OfficialLetterheadProps {
  title: string;
  subtitle?: string;
  compact?: boolean;
}

export const OfficialLetterhead: React.FC<OfficialLetterheadProps> = ({
  title,
  subtitle,
  compact = false,
}) => {
  const logoSize = compact ? 52 : 68;

  return (
    <div className={`border-b-2 border-slate-900 ${compact ? 'pb-2 mb-2.5' : 'pb-3 mb-4'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="shrink-0">
          <LencanaSekolah size={logoSize} />
        </div>

        <div className="flex-1 text-center leading-tight min-w-0">
          <h1
            className={`font-bold text-slate-950 tracking-tight ${
              compact ? 'text-[12.5px]' : 'text-[15px]'
            }`}
          >
            {SCHOOL_INFO.nama}
          </h1>
          <p className={`text-slate-700 font-medium ${compact ? 'text-[9.5px] mt-0.5' : 'text-[11px] mt-0.5'}`}>
            {SCHOOL_INFO.alamat}
          </p>
          <p
            className={`font-bold text-blue-950 ${
              compact ? 'text-[10px] mt-0.5' : 'text-[12px] mt-1'
            }`}
          >
            {SCHOOL_INFO.program}
          </p>
          <div
            className={`inline-block border-t border-slate-400 pt-1 mt-1 font-bold text-slate-950 tracking-wide ${
              compact ? 'text-[11.5px]' : 'text-[13.5px]'
            }`}
          >
            {title}
          </div>
          {subtitle && (
            <p className={`text-slate-600 font-medium ${compact ? 'text-[9px] mt-0.5' : 'text-[10.5px] mt-0.5'}`}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="shrink-0">
          <LencanaTS25 size={logoSize} />
        </div>
      </div>
    </div>
  );
};
