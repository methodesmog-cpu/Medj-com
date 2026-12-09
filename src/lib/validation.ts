import type { AllowedEmoji } from '../types/messaging';

export const VALIDATION_CONSTANTS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMAIL_MIN_LENGTH: 3,
  EMAIL_MAX_LENGTH: 254,
  DISPLAY_NAME_MIN_LENGTH: 1,
  DISPLAY_NAME_MAX_LENGTH: 80,
  PHOTO_URL_MAX_LENGTH: 500,
  BIO_MAX_LENGTH: 160,
  TITLE_MIN_LENGTH: 1,
  TITLE_MAX_LENGTH: 80,
  PARTICIPANTS_MIN: 1,
  PARTICIPANTS_MAX: 25,
  LAST_MESSAGE_TEXT_MAX_LENGTH: 300,
  MESSAGE_TEXT_MIN_LENGTH: 1,
  MESSAGE_TEXT_MAX_LENGTH: 2000,
  REPLY_TEXT_MAX_LENGTH: 200,
  SDP_MAX_LENGTH: 25000,
  CANDIDATE_MAX_LENGTH: 1000,
} as const;

export const ALLOWED_EMOJIS: readonly AllowedEmoji[] = ['👍', '❤️', '😂', '😮', '🎉', '🙏'];

export function isValidId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= VALIDATION_CONSTANTS.ID_MAX_LENGTH &&
    VALIDATION_CONSTANTS.ID_PATTERN.test(value)
  );
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeDisplayName(name: string | null | undefined, fallback = 'Utilisateur'): string {
  const cleaned = (name ?? '').trim().slice(0, VALIDATION_CONSTANTS.DISPLAY_NAME_MAX_LENGTH);
  return cleaned.length >= VALIDATION_CONSTANTS.DISPLAY_NAME_MIN_LENGTH ? cleaned : fallback;
}

export function sanitizePhotoUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > VALIDATION_CONSTANTS.PHOTO_URL_MAX_LENGTH) return undefined;
  return trimmed;
}
