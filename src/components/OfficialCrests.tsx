import React from 'react';

const SCHOOL_LOGO_STORAGE_KEY = 'ppki_smkdwms_school_logo';
const TS25_LOGO_STORAGE_KEY = 'ppki_smkdwms_ts25_logo';

export const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/images__1__e244100f.jpeg';
export const DEFAULT_TS25_LOGO = '/assets/aistudio/images__2__2d9b9ab9.jpeg';

export function getCustomLogo(type: 'school' | 'ts25'): string | null {
  try {
    return localStorage.getItem(type === 'school' ? SCHOOL_LOGO_STORAGE_KEY : TS25_LOGO_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setCustomLogo(type: 'school' | 'ts25', dataUrl: string | null): void {
  try {
    const key = type === 'school' ? SCHOOL_LOGO_STORAGE_KEY : TS25_LOGO_STORAGE_KEY;
    if (dataUrl) {
      localStorage.setItem(key, dataUrl);
    } else {
      localStorage.removeItem(key);
    }
    window.dispatchEvent(new CustomEvent('ppki-logo-updated'));
  } catch {
    // Ignore storage errors
  }
}

interface CrestProps {
  size?: number;
  className?: string;
}

export const LencanaSekolah: React.FC<CrestProps> = ({ size = 64, className = '' }) => {
  const [customSrc, setCustomSrc] = React.useState<string | null>(() => getCustomLogo('school'));

  React.useEffect(() => {
    const onUpdate = () => setCustomSrc(getCustomLogo('school'));
    window.addEventListener('ppki-logo-updated', onUpdate);
    return () => window.removeEventListener('ppki-logo-updated', onUpdate);
  }, []);

  return (
    <img
      src={customSrc || DEFAULT_SCHOOL_LOGO}
      alt="Lencana Rasmi SMK Dato' Wan Mohd Saman"
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
      className={`object-contain shrink-0 ${className}`}
    />
  );
};

export const LencanaTS25: React.FC<CrestProps> = ({ size = 64, className = '' }) => {
  const [customSrc, setCustomSrc] = React.useState<string | null>(() => getCustomLogo('ts25'));

  React.useEffect(() => {
    const onUpdate = () => setCustomSrc(getCustomLogo('ts25'));
    window.addEventListener('ppki-logo-updated', onUpdate);
    return () => window.removeEventListener('ppki-logo-updated', onUpdate);
  }, []);

  return (
    <img
      src={customSrc || DEFAULT_TS25_LOGO}
      alt="Lencana Rasmi TS25 Program Transformasi Sekolah 2025"
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
      className={`object-contain shrink-0 ${className}`}
    />
  );
};
