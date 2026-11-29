import React from 'react';

export const OFFICIAL_LOGO_PATH = '/assets/aistudio/Gemini_Generated_Image_7v850s7v850s7v85_5d6d6eab.jpg';

interface RawafidLogoProps {
  variant?: 'icon' | 'full';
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
  const src = customSrc || OFFICIAL_LOGO_PATH;
  if (variant === 'icon') {
    return (
      <img
        src={src}
        alt="الروافد لحلول الطاقة البديلة"
        style={{
          width: width ? `${width}px` : '40px',
          height: height ? `${height}px` : '40px',
        }}
        className={`object-contain bg-white rounded-lg p-0.5 ${className}`}
      />
    );
  }

  return (
    <img
      src={src}
      alt="الروافد لحلول الطاقة البديلة - RAWAFED ENERGY SOLUTIONS"
      style={{
        width: width ? `${width}px` : '175px',
        height: height ? `${height}px` : '102px',
      }}
      className={`object-contain mix-blend-multiply ${className}`}
    />
  );
};
