/**
 * 《潮蝕協議》客製化內嵌 SVG 圖示與標題徽章（嚴禁使用 Emoji）
 */
import React from 'react';

export function TitleEmblemSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 380 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="潮蝕協議"
    >
      {/* 戰術防線徽記 */}
      <g>
        <polygon
          points="14,16 54,16 64,26 64,66 54,76 14,76 4,66 4,26"
          fill="#161b22"
          stroke="#e0912a"
          strokeWidth="2"
        />
        <polygon
          points="20,24 48,24 55,31 55,61 48,68 20,68 13,61 13,31"
          fill="#0d1014"
          stroke="#475569"
          strokeWidth="1"
        />
        {/* 潮蝕波紋與裂口線條 */}
        <path
          d="M19 46 C26 36, 32 56, 39 46 C44 38, 49 48, 51 44"
          stroke="#e0912a"
          strokeWidth="3"
          strokeLinecap="square"
        />
        <path
          d="M21 57 C28 50, 35 63, 47 54"
          stroke="#84cc16"
          strokeWidth="2"
          strokeLinecap="square"
        />
        <line x1="34" y1="26" x2="34" y2="36" stroke="#cbd5e1" strokeWidth="2" />
      </g>

      {/* 主標題與副標 */}
      <text
        x="82"
        y="52"
        fill="#f1f5f9"
        fontFamily="'Noto Sans TC', sans-serif"
        fontWeight="900"
        fontSize="40"
        letterSpacing="6"
      >
        潮蝕協議
      </text>
      <line x1="82" y1="64" x2="364" y2="64" stroke="#475569" strokeWidth="1" />
      <line x1="82" y1="64" x2="152" y2="64" stroke="#e0912a" strokeWidth="2.5" />
      <text
        x="83"
        y="82"
        fill="#94a3b8"
        fontFamily="'Chakra Petch', sans-serif"
        fontWeight="600"
        fontSize="13"
        letterSpacing="3.2"
      >
        TIDE EROSION PROTOCOL
      </text>
    </svg>
  );
}

export function IconVolume({ muted, className = 'w-4 h-4' }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <polygon points="4,9 9,9 14,4 14,20 9,15 4,15" fill="currentColor" fillOpacity="0.18" />
      {muted ? (
        <>
          <line x1="17" y1="9" x2="22" y2="15" />
          <line x1="22" y1="9" x2="17" y2="15" />
        </>
      ) : (
        <>
          <path d="M17 9a4 4 0 0 1 0 6" />
          <path d="M19.5 6.5a8 8 0 0 1 0 11" />
        </>
      )}
    </svg>
  );
}

export function IconPause({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" fill="currentColor" fillOpacity="0.22" />
      <rect x="14" y="5" width="4" height="14" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
}

export function IconRestart({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <polyline points="20 4 20 9 15 9" />
    </svg>
  );
}

export function IconStats({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <rect x="4" y="13" width="4" height="7" fill="currentColor" fillOpacity="0.22" />
      <rect x="10" y="9" width="4" height="11" fill="currentColor" fillOpacity="0.22" />
      <rect x="16" y="5" width="4" height="15" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
}

export function IconShield({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path d="M12 3L5 6v6c0 4.6 3 8 7 9 4-1 7-4.4 7-9V6l-7-3z" fill="currentColor" fillOpacity="0.16" />
    </svg>
  );
}

export function IconWeapon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M19 5L9 15" />
      <path d="M15 5h4v4" />
      <path d="M7 13l4 4" />
      <path d="M5 19l3-3" />
    </svg>
  );
}

export function IconChest({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <rect x="3" y="7" width="18" height="12" fill="currentColor" fillOpacity="0.14" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <rect x="10" y="10" width="4" height="4" fill="currentColor" />
    </svg>
  );
}

export function IconTree({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
      <circle cx="12" cy="4" r="2" />
      <circle cx="12" cy="20" r="2" />
      <circle cx="4" cy="12" r="2" />
      <circle cx="20" cy="12" r="2" />
      <line x1="12" y1="6" x2="12" y2="9.5" />
      <line x1="12" y1="14.5" x2="12" y2="18" />
      <line x1="6" y1="12" x2="9.5" y2="12" />
      <line x1="14.5" y1="12" x2="18" y2="12" />
    </svg>
  );
}

export function IconMap({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <polygon points="3,6 9,4 15,6 21,4 21,18 15,20 9,18 3,20" fill="currentColor" fillOpacity="0.14" />
      <line x1="9" y1="4" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="20" />
    </svg>
  );
}

export function IconClose({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" className={className} aria-hidden="true">
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

export function IconCredit({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <polygon points="12,3 20,8 20,16 12,21 4,16 4,8" fill="currentColor" fillOpacity="0.18" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconEye({ active, className = 'w-4 h-4' }: { active: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" fill="currentColor" fillOpacity={active ? '0.18' : '0'} />
      <circle cx="12" cy="12" r="3" />
      {!active && <line x1="4" y1="4" x2="20" y2="20" />}
    </svg>
  );
}

export function IconTouch({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" fill="currentColor" fillOpacity="0.12" />
      <line x1="8" y1="10" x2="8" y2="14" />
      <line x1="6" y1="12" x2="10" y2="12" />
      <circle cx="15.5" cy="11" r="1.2" fill="currentColor" />
      <circle cx="18" cy="13.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function IconJump({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" className={className} aria-hidden="true">
      <polyline points="6 13 12 7 18 13" />
      <line x1="12" y1="7" x2="12" y2="19" />
      <line x1="6" y1="21" x2="18" y2="21" />
    </svg>
  );
}

export function IconSkill({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" className={className} aria-hidden="true">
      <polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="currentColor" fillOpacity="0.2" />
    </svg>
  );
}

export function IconRadar({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" strokeOpacity="0.6" />
      <line x1="12" y1="12" x2="18.2" y2="6.2" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function IconDossier({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M5 4h10l4 4v12H5V4z" fill="currentColor" fillOpacity="0.14" />
      <polyline points="15 4 15 8 19 8" />
      <line x1="8" y1="12" x2="16" y2="12" />
      <line x1="8" y1="16" x2="14" y2="16" />
    </svg>
  );
}

export function IconReroll({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 15.36-6.36L21 8" />
      <polyline points="21 3 21 8 16 8" />
      <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" />
      <polyline points="3 21 3 16 8 16" />
    </svg>
  );
}

export function IconDownload({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M12 4v11" />
      <polyline points="7 11 12 16 17 11" />
      <line x1="5" y1="20" x2="19" y2="20" />
    </svg>
  );
}

export function IconUpload({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M12 16V5" />
      <polyline points="7 9 12 4 17 9" />
      <line x1="5" y1="20" x2="19" y2="20" />
    </svg>
  );
}

export function IconTrophy({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" className={className} aria-hidden="true">
      <path d="M7 4h10v6a5 5 0 0 1-10 0V4z" fill="currentColor" fillOpacity="0.16" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3" />
      <path d="M17 6h3v2a3 3 0 0 1-3 3" />
      <line x1="12" y1="15" x2="12" y2="19" />
      <line x1="8" y1="20" x2="16" y2="20" />
    </svg>
  );
}
