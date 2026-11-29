import React from 'react';

export const OFFICIAL_LOGO_PATH = '/assets/aistudio/Gemini_Generated_Image_7v850s7v850s7v85_5d6d6eab.jpg';
const PREVIOUS_GENERATED_LOGO_PATH = '/src/assets/images/rawafid_erp_logo_1795950653846.jpg';

interface RawafidLogoProps {
  variant?: 'header' | 'hero' | 'icon' | 'full';
  width?: number;
  height?: number;
  className?: string;
  customSrc?: string;
}

export const RawafidLogo: React.FC<RawafidLogoProps> = ({
  variant = 'full',
  width,
  height,
  className = '',
  customSrc,
}) => {
  const normalizedCustom =
    customSrc && customSrc !== PREVIOUS_GENERATED_LOGO_PATH ? customSrc : undefined;
  const src = normalizedCustom || OFFICIAL_LOGO_PATH;

  if (variant === 'header') {
    return (
      <div
        className={`rounded-xl bg-white px-2 py-1 shadow-sm ring-1 ring-[#06294e]/15 dark:ring-white/15 flex items-center justify-center overflow-hidden shrink-0 ${className}`}
        style={{
          width: width ? `${width}px` : undefined,
          height: height ? `${height}px` : undefined,
        }}
      >
        <img
          src={src}
          alt="الروافد لحلول الطاقة البديلة - RAWAFED ENERGY SOLUTIONS"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain select-none"
        />
      </div>
    );
  }

  if (variant === 'hero') {
    return (
      <div
        className={`rounded-2xl bg-white p-2 shadow-lg ring-1 ring-[#06294e]/15 dark:ring-white/15 flex items-center justify-center overflow-hidden shrink-0 ${className}`}
        style={{
          width: width ? `${width}px` : undefined,
          height: height ? `${height}px` : undefined,
        }}
      >
        <img
          src={src}
          alt="الروافد لحلول الطاقة البديلة - RAWAFED ENERGY SOLUTIONS"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain select-none"
        />
      </div>
    );
  }

  if (variant === 'icon') {
    return (
      <div
        className={`rounded-xl bg-white px-1.5 py-1 shadow-sm ring-1 ring-[#06294e]/15 dark:ring-white/15 flex items-center justify-center overflow-hidden shrink-0 ${className}`}
        style={{
          width: width ? `${width}px` : '72px',
          height: height ? `${height}px` : '48px',
        }}
      >
        <img
          src={src}
          alt="الروافد لحلول الطاقة البديلة"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain select-none"
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="الروافد لحلول الطاقة البديلة - RAWAFED ENERGY SOLUTIONS"
      referrerPolicy="no-referrer"
      style={{
        width: width ? `${width}px` : '144px',
        height: height ? `${height}px` : '96px',
      }}
      className={`object-contain mix-blend-multiply ${className}`}
    />
  );
};
