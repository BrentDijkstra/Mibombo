import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { nl } from 'date-fns/locale';
import { DUTCH_MONTHS } from './constants';
import type { AvailabilityOverride, AvailabilityStatus, Member, VideoProvider } from '../types';

export function formatDutchDateTime(iso?: string): string {
  if (!iso) return 'Nog te bepalen';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, "EEE d MMM yyyy 'om' HH:mm", { locale: nl });
}

export function formatDutchDate(iso?: string): string {
  if (!iso) return 'Nog te bepalen';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, 'd MMMM yyyy', { locale: nl });
}

export function formatDutchShortDate(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, 'd MMM HH:mm', { locale: nl });
}

export function formatRelativeDutch(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  return formatDistanceToNow(d, { addSuffix: true, locale: nl });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayDateKey(): string {
  return toDateKey(new Date());
}

export function formatBirthdayLabel(day?: number | null, month?: number | null): string {
  if (!day || !month || month < 1 || month > 12) return 'Nog niet ingevuld';
  return `${day} ${DUTCH_MONTHS[month - 1]}`;
}

export function daysUntilBirthday(day?: number | null, month?: number | null): number | null {
  if (!day || !month || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today.getFullYear(), month - 1, day);
  if (next < today) {
    next = new Date(today.getFullYear() + 1, month - 1, day);
  }
  const diffMs = next.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getMemberAvailabilityForDate(
  member: Member,
  dateKey: string,
  overrides: AvailabilityOverride[],
): AvailabilityStatus {
  const override = overrides.find(
    (o) => o.memberKey === member.memberKey && o.dateKey === dateKey,
  );
  if (override) return override.status;
  const parsed = parseISO(dateKey);
  if (!isValid(parsed)) return 'unset';
  const dayKey = String(parsed.getDay());
  return member.recurringAvailability?.[dayKey] || 'unset';
}

export function isMeetupExpired(scheduledAt: string): boolean {
  const d = parseISO(scheduledAt);
  if (!isValid(d)) return false;
  const fourHoursMs = 4 * 60 * 60 * 1000;
  return Date.now() > d.getTime() + fourHoursMs;
}

export function getFourHoursAfterIso(scheduledAt: string): string {
  const d = parseISO(scheduledAt);
  if (!isValid(d)) return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return new Date(d.getTime() + 4 * 60 * 60 * 1000).toISOString();
}

export function getGoogleMapsSearchUrl(locationName?: string, address?: string): string {
  const query = [locationName, address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function getGoogleMapsDirectionsUrl(locationName?: string, address?: string): string {
  const dest = [locationName, address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function safeImageSrc(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/src/assets/')) return url;
  if (url.startsWith('data:image/jpeg;base64,') || url.startsWith('data:image/png;base64,') || url.startsWith('data:image/webp;base64,')) {
    return url;
  }
  return isSafeHttpUrl(url) ? url : '';
}

export interface ParsedVideoEmbed {
  provider: VideoProvider;
  embedUrl: string;
  sourceUrl: string;
  thumbnailUrl: string;
}

export function getVideoProviderLabel(provider?: VideoProvider): string {
  switch (provider) {
    case 'youtube':
      return 'YouTube';
    case 'drive':
      return 'Google Drive';
    case 'vimeo':
      return 'Vimeo';
    case 'direct':
      return 'Video';
    default:
      return 'Video';
  }
}

export function parseVideoEmbed(rawUrl?: string): ParsedVideoEmbed | null {
  if (!rawUrl) return null;
  let candidate = rawUrl.trim();
  if (!candidate) return null;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  // Upgrade http to https for embed safety on HTTPS production hosts
  parsed.protocol = 'https:';

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  // YouTube (watch, youtu.be, shorts, live, embed)
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com'
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = path.split('/').filter(Boolean)[0] || '';
    } else if (path === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else {
      const m = path.match(/^\/(?:embed|shorts|live|v)\/([a-zA-Z0-9_-]{6,20})/);
      if (m) videoId = m[1];
    }
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
        sourceUrl: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnailUrl: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
      };
    }
    return null;
  }

  // Google Drive (/file/d/{id}/... or ?id={id})
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/^\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    const id = fileMatch?.[1] || parsed.searchParams.get('id') || '';
    if (/^[a-zA-Z0-9_-]{10,80}$/.test(id)) {
      return {
        provider: 'drive',
        embedUrl: `https://drive.google.com/file/d/${id}/preview`,
        sourceUrl: `https://drive.google.com/file/d/${id}/view`,
        thumbnailUrl: '',
      };
    }
    return null;
  }

  // Vimeo (including unlisted hash URLs like vimeo.com/123456789/abcdef)
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const m = path.match(/^\/(?:video\/)?(\d{5,15})(?:\/([a-zA-Z0-9]+))?/);
    if (m) {
      const id = m[1];
      const hash = m[2] || parsed.searchParams.get('h') || '';
      const validHash = hash && /^[a-zA-Z0-9]{4,32}$/.test(hash) ? hash : '';
      return {
        provider: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${id}${validHash ? `?h=${validHash}` : ''}`,
        sourceUrl: `https://vimeo.com/${id}${validHash ? `/${validHash}` : ''}`,
        thumbnailUrl: '',
      };
    }
    return null;
  }

  // Direct HTTPS video file (.mp4, .mov, .webm, .m4v)
  if (/\.(mp4|mov|webm|m4v)$/i.test(path)) {
    const safeUrl = parsed.toString();
    return {
      provider: 'direct',
      embedUrl: safeUrl,
      sourceUrl: safeUrl,
      thumbnailUrl: '',
    };
  }

  return null;
}

/**
 * Resize and compress a user-uploaded or camera-captured image safely on iPhone Safari, Android, and Desktop.
 * Uses createImageBitmap (with URL.createObjectURL + img.decode() fallback) to avoid iOS canvas memory limits
 * that can produce black images when piping raw 12MP/HEIC photos via FileReader.readAsDataURL.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 1024,
  quality = 0.8,
): Promise<string> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error('Kies een geldig afbeeldingsbestand (JPG, PNG, WebP of HEIC).');
  }

  let drawSource: CanvasImageSource | null = null;
  let sourceWidth = 0;
  let sourceHeight = 0;
  let cleanup: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
        } as ImageBitmapOptions);
        drawSource = bitmap;
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
        cleanup = () => bitmap.close();
      } catch {
        // Fallback to HTMLImageElement + ObjectURL below
      }
    }

    if (!drawSource) {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = 'async';
      img.src = objectUrl;
      cleanup = () => URL.revokeObjectURL(objectUrl);

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Kon de afbeelding niet openen. Probeer een andere foto.'));
      });
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // onload already succeeded
        }
      }
      drawSource = img;
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
    }

    if (!sourceWidth || !sourceHeight) {
      throw new Error('Kon de afmetingen van de foto niet lezen.');
    }

    const scale = Math.min(1, maxWidth / Math.max(sourceWidth, sourceHeight));
    const w = Math.max(1, Math.round(sourceWidth * scale));
    const h = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas wordt niet ondersteund in deze browser.');
    }

    // Fill calm base color to prevent transparent/black JPEG artifacts
    ctx.fillStyle = '#0D1626';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(drawSource, 0, 0, w, h);

    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length > 580_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }
    if (dataUrl.length > 620_000) {
      const tinyScale = 0.72;
      canvas.width = Math.max(1, Math.round(w * tinyScale));
      canvas.height = Math.max(1, Math.round(h * tinyScale));
      ctx.fillStyle = '#0D1626';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(drawSource, 0, 0, canvas.width, canvas.height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.56);
    }

    // Free canvas backing store immediately on iOS
    canvas.width = 1;
    canvas.height = 1;
    return dataUrl;
  } finally {
    cleanup?.();
  }
}

export function slugifyMemberKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function formatTimeShort(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  return format(d, 'HH:mm', { locale: nl });
}

export function formatChatTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (!isValid(d)) return '';
  const today = new Date();
  const isToday =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (isToday) return format(d, 'HH:mm', { locale: nl });
  return format(d, 'd MMM HH:mm', { locale: nl });
}

export function getInitials(name?: string): string {
  if (!name) return 'MC';
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] || '').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
}
