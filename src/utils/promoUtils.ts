import { EventoCampTorneo, PromoEvento } from '../firebase-societa';

export interface PromoStatus {
  enabled: boolean;
  isValidNow: boolean;
  isExpired: boolean;
  daysLeft: number;
  hoursLeft: number;
  minutesLeft: number;
  secondsLeft: number;
  deadlineLabel: string;
  countdownText: string;
}

/**
 * Checks whether a cover/poster URL string is renderable in an <img> tag
 * (supports remote HTTP(S) URLs, compressed DataURL fallbacks, and local public paths).
 */
export function isValidImageSrc(src?: string | null): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  );
}

/**
 * Collects all poster / locandina images for an event (main cover + extra posters), deduplicated.
 */
export function getAllPosterImages(evento: Partial<EventoCampTorneo>): string[] {
  const candidates: string[] = [];
  if (isValidImageSrc(evento.locandinaUrl)) {
    candidates.push(evento.locandinaUrl!.trim());
  }
  if (Array.isArray(evento.locandineExtra)) {
    for (const url of evento.locandineExtra) {
      if (isValidImageSrc(url) && !candidates.includes(url.trim())) {
        candidates.push(url.trim());
      }
    }
  }
  return candidates;
}

/**
 * Formats an ISO YYYY-MM-DD date string in Italian DD/MM/YYYY format.
 */
export function formatDateIT(isoDate?: string): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Computes real-time promo validity and remaining countdown given an optional deadline (YYYY-MM-DD).
 * A date like "2026-12-31" remains valid until 23:59:59 local time on that day.
 */
export function getPromoStatus(promo?: PromoEvento, nowMs: number = Date.now()): PromoStatus {
  if (!promo || !promo.attiva) {
    return {
      enabled: false,
      isValidNow: false,
      isExpired: false,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      secondsLeft: 0,
      deadlineLabel: '',
      countdownText: ''
    };
  }

  const label = promo.etichettaScadenza?.trim()
    || (promo.scadenzaData ? `Valida fino al ${formatDateIT(promo.scadenzaData)}` : '');

  if (!promo.scadenzaData) {
    return {
      enabled: true,
      isValidNow: true,
      isExpired: false,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      secondsLeft: 0,
      deadlineLabel: label,
      countdownText: label || 'Offerta a tempo limitato'
    };
  }

  const parts = promo.scadenzaData.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!parts) {
    return {
      enabled: true,
      isValidNow: true,
      isExpired: false,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      secondsLeft: 0,
      deadlineLabel: label,
      countdownText: label
    };
  }

  const deadlineEnd = new Date(
    Number(parts[1]),
    Number(parts[2]) - 1,
    Number(parts[3]),
    23,
    59,
    59,
    999
  ).getTime();

  const diff = deadlineEnd - nowMs;
  if (diff <= 0) {
    return {
      enabled: true,
      isValidNow: false,
      isExpired: true,
      daysLeft: 0,
      hoursLeft: 0,
      minutesLeft: 0,
      secondsLeft: 0,
      deadlineLabel: label,
      countdownText: 'Promozione scaduta'
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const daysLeft = Math.floor(totalSeconds / 86400);
  const hoursLeft = Math.floor((totalSeconds % 86400) / 3600);
  const minutesLeft = Math.floor((totalSeconds % 3600) / 60);
  const secondsLeft = totalSeconds % 60;

  const countdownText = daysLeft > 0
    ? `${daysLeft}g ${hoursLeft}h ${minutesLeft}m`
    : `${hoursLeft}h ${minutesLeft}m ${secondsLeft}s`;

  return {
    enabled: true,
    isValidNow: true,
    isExpired: false,
    daysLeft,
    hoursLeft,
    minutesLeft,
    secondsLeft,
    deadlineLabel: label,
    countdownText
  };
}
