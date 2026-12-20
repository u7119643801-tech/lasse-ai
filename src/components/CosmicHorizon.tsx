import React from 'react';

export function CosmicHorizon() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Deep cosmic atmospheric gradients */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 50% 42%, rgba(56, 152, 255, 0.36) 0%, rgba(109, 40, 217, 0.32) 48%, rgba(5, 9, 24, 0.96) 100%)',
        }}
      />

      {/* Luminous floating light fields behind glass panels for refraction & depth */}
      <div
        className="absolute top-24 left-[6%] w-80 h-80 rounded-full opacity-50 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(56, 189, 248, 0.52), transparent 70%)',
        }}
      />
      <div
        className="absolute bottom-24 right-[8%] w-96 h-96 rounded-full opacity-45 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(168, 85, 247, 0.52), transparent 70%)',
        }}
      />

      {/* Glowing planet sphere upper-right behind hero */}
      <div
        className="absolute -top-24 right-[-6%] w-[520px] h-[520px] rounded-full opacity-55 blur-[1px]"
        style={{
          background:
            'radial-gradient(circle at 32% 32%, rgba(125, 211, 252, 0.55), rgba(59, 130, 246, 0.25) 48%, rgba(15, 23, 42, 0.05) 75%)',
          boxShadow: 'inset -30px -30px 90px rgba(8, 12, 32, 0.85), 0 0 110px rgba(56, 189, 248, 0.24)',
        }}
      />

      {/* Orbital light arc */}
      <div
        className="absolute top-[-15%] left-[12%] w-[900px] h-[900px] rounded-full border border-sky-300/15 opacity-60"
        style={{
          boxShadow: '0 0 60px rgba(56, 189, 248, 0.14)',
        }}
      />

      {/* Starfield & nebula glow */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-75"
      >
        <defs>
          <linearGradient id="horizonGlow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="72%" stopColor="#60a5fa" stopOpacity="0.22" />
            <stop offset="82%" stopColor="#93c5fd" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="mountainLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#090f26" stopOpacity="0.98" />
          </linearGradient>
          <linearGradient id="mountainRidge" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#1e293b" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lakeReflect" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#1e1b4b" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#050816" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Subtle star dots */}
        <g fill="#e0f2fe" fillOpacity="0.65">
          <circle cx="120" cy="110" r="1.2" />
          <circle cx="240" cy="70" r="1" />
          <circle cx="380" cy="150" r="1.5" />
          <circle cx="520" cy="85" r="1.1" />
          <circle cx="690" cy="130" r="1.4" />
          <circle cx="840" cy="60" r="1.2" />
          <circle cx="990" cy="175" r="1" />
          <circle cx="1140" cy="95" r="1.6" />
          <circle cx="1310" cy="160" r="1.2" />
          <circle cx="180" cy="280" r="1.1" />
          <circle cx="440" cy="240" r="1" />
          <circle cx="1260" cy="290" r="1.3" />
          <circle cx="760" cy="210" r="1" />
        </g>

        {/* Horizon atmospheric glow */}
        <rect x="0" y="340" width="1440" height="420" fill="url(#horizonGlow)" />

        {/* Mountain silhouette left */}
        <path
          d="M0 735 L0 545 L115 470 L215 565 L320 455 L455 615 L570 570 L690 715 L720 735 Z"
          fill="url(#mountainLeft)"
        />
        <path
          d="M115 470 L165 550 L215 565 M320 455 L370 575 L455 615"
          stroke="url(#mountainRidge)"
          strokeWidth="2"
          fill="none"
        />

        {/* Mountain silhouette right */}
        <path
          d="M720 735 L865 610 L985 520 L1100 595 L1235 445 L1365 560 L1440 500 L1440 735 Z"
          fill="url(#mountainLeft)"
        />
        <path
          d="M985 520 L1035 585 L1100 595 M1235 445 L1295 545 L1365 560"
          stroke="url(#mountainRidge)"
          strokeWidth="2"
          fill="none"
        />

        {/* Reflective lake floor */}
        <rect x="0" y="735" width="1440" height="165" fill="url(#lakeReflect)" />
        <ellipse cx="720" cy="740" rx="460" ry="18" fill="#93c5fd" fillOpacity="0.22" />
        <ellipse cx="720" cy="770" rx="280" ry="8" fill="#a855f7" fillOpacity="0.16" />
      </svg>
    </div>
  );
}
