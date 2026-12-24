import React from 'react';
import { ASSETS } from '../lib/constants';
import { safeImageSrc } from '../lib/helpers';

interface BrandLogoProps {
  appName?: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'compact';
  onClick?: () => void;
}

/**
 * Resolves the official Mibombo Connect real logo, falling back away from
 * any legacy generated emblem path stored in older siteConfig records.
 */
export function resolveRealLogo(logoUrl?: string): string {
  const safe = safeImageSrc(logoUrl);
  if (!safe || safe.includes('mibombo_logo_emblem_')) {
    return ASSETS.logoEmblem;
  }
  return safe;
}

export function BrandLogo({
  appName = 'Mibombo Connect',
  logoUrl,
  size = 'md',
  variant = 'full',
  onClick,
}: BrandLogoProps) {
  const src = resolveRealLogo(logoUrl);

  const imgClass =
    variant === 'compact'
      ? size === 'sm'
        ? 'h-9 w-auto max-w-[116px]'
        : 'h-11 w-auto max-w-[140px]'
      : size === 'xl'
        ? 'h-28 sm:h-36 w-auto max-w-full'
        : size === 'lg'
          ? 'h-20 sm:h-24 w-auto max-w-full'
          : size === 'sm'
            ? 'h-10 w-auto max-w-[155px]'
            : 'h-14 w-auto max-w-[200px]';

  const content = (
    <div className="inline-flex items-center min-w-0 select-none">
      <img
        src={src}
        alt={appName}
        referrerPolicy="no-referrer"
        className={`${imgClass} object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.35)]`}
      />
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={appName}
        className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FB3D5] rounded-2xl transition-opacity hover:opacity-90 cursor-pointer"
      >
        {content}
      </button>
    );
  }
  return content;
}

export function MemberAvatar({
  name,
  photoUrl,
  size = 'md',
}: {
  name: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const src = safeImageSrc(photoUrl);
  const dims =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
        ? 'h-8 w-8 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-base'
          : size === 'xl'
            ? 'h-20 w-20 text-2xl'
            : 'h-10 w-10 text-sm';

  const initials = (name || '?').trim().slice(0, 2).toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-full object-cover border border-white/15 bg-[#0D1626] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${dims} rounded-full bg-[#7FB3D5]/16 border border-[#7FB3D5]/28 text-[#DCEAF5] font-semibold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}
