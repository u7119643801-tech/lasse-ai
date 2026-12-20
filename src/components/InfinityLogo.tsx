import React, { useId } from 'react';

interface InfinityLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function InfinityLogo({ size = 'md', className = '' }: InfinityLogoProps) {
  const id = useId().replace(/:/g, '');
  const gradId = `lasse-inf-grad-${id}`;
  const glowId = `lasse-inf-glow-${id}`;

  const dimensions =
    size === 'sm'
      ? 'w-9 h-6'
      : size === 'lg'
        ? 'w-36 h-20 sm:w-44 sm:h-24'
        : 'w-16 h-10';

  return (
    <svg
      viewBox="0 0 220 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${dimensions} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="15" y1="20" x2="205" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="35%" stopColor="#60a5fa" />
          <stop offset="70%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#e879f9" />
        </linearGradient>
        <filter id={glowId} x="-25%" y="-35%" width="150%" height="170%">
          <feGaussianBlur stdDeviation="7" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path
        d="M65 25C40 25 22 40 22 55C22 70 40 85 65 85C92 85 104 65 110 55C116 45 128 25 155 25C180 25 198 40 198 55C198 70 180 85 155 85C128 85 116 65 110 55C104 45 92 25 65 25Z"
        stroke={`url(#${gradId})`}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />
      <path
        d="M65 25C40 25 22 40 22 55C22 70 40 85 65 85C92 85 104 65 110 55C116 45 128 25 155 25C180 25 198 40 198 55C198 70 180 85 155 85C128 85 116 65 110 55C104 45 92 25 65 25Z"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
