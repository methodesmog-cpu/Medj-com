import type { AllowedEmoji, MessageAttachment } from '../types/messaging';

export const VALIDATION_CONSTANTS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  EMAIL_MIN_LENGTH: 3,
  EMAIL_MAX_LENGTH: 254,
  DISPLAY_NAME_MIN_LENGTH: 1,
  DISPLAY_NAME_MAX_LENGTH: 80,
  PHOTO_URL_MAX_LENGTH: 500,
  PHONE_MIN_LENGTH: 6,
  PHONE_MAX_LENGTH: 24,
  PHONE_PATTERN: /^(|[0-9+()\s.-]{6,24})$/,
  PHONE_HASH_MAX_LENGTH: 64,
  PHONE_HASH_PATTERN: /^(|[a-f0-9]{64})$/,
  BIO_MAX_LENGTH: 160,
  TITLE_MIN_LENGTH: 1,
  TITLE_MAX_LENGTH: 80,
  PARTICIPANTS_MIN: 1,
  PARTICIPANTS_MAX: 25,
  LAST_MESSAGE_TEXT_MAX_LENGTH: 300,
  MESSAGE_TEXT_MIN_LENGTH: 1,
  MESSAGE_TEXT_MAX_LENGTH: 2000,
  REPLY_TEXT_MAX_LENGTH: 200,
  ATTACHMENT_NAME_MAX_LENGTH: 160,
  ATTACHMENT_TYPE_MAX_LENGTH: 100,
  ATTACHMENT_SIZE_MAX: 300000,
  ATTACHMENT_DATA_MAX_LENGTH: 420000,
  SDP_MAX_LENGTH: 25000,
  CANDIDATE_MAX_LENGTH: 1000,
} as const;

export const ALLOWED_EMOJIS: readonly AllowedEmoji[] = [
  '👍',
  '❤️',
  '😂',
  '😮',
  '🎉',
  '🙏',
  '🔥',
  '👏',
  '😍',
  '😢',
  '🤔',
  '💯',
];

export const COMPOSER_EMOJIS: readonly string[] = [
  '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
  '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘',
  '😋', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥳',
  '😏', '😔', '😢', '😭', '😤', '😠', '🤯', '😱',
  '🤗', '🤔', '🤫', '🤭', '😴', '😷', '🤒', '🤕',
  '👍', '👎', '👏', '🙌', '🤝', '🙏', '💪', '✌️',
  '👌', '🤌', '👋', '🫶', '❤️', '🧡', '💛', '💚',
  '💙', '💜', '🖤', '🤍', '💔', '💖', '💯', '🔥',
  '✨', '⭐', '🌟', '🎉', '🎊', '🎁', '🏆', '☕',
  '🍕', '🍔', '🍓', '🌹', '☀️', '🌙', '⚡', '✅',
  '📞', '💬', '📸', '🎵', '🚀', '✈️', '🇩🇿', '🇫🇷',
];

const BLOCKED_ATTACHMENT_TYPES = new Set([
  'text/html',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
]);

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
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function sanitizePhoneNumber(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().slice(0, VALIDATION_CONSTANTS.PHONE_MAX_LENGTH);
  if (!cleaned) return '';
  if (!VALIDATION_CONSTANTS.PHONE_PATTERN.test(cleaned)) {
    throw new Error('Format de numéro invalide (utilisez des chiffres, +, espaces ou tirets, ex. +33 6 12 34 56 78).');
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 6) {
    throw new Error('Le numéro de téléphone doit contenir au moins 6 chiffres.');
  }
  return cleaned;
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '').replace(/^00/, '');
}

export async function hashPhoneNumber(raw: string): Promise<string> {
  const normalized = normalizePhoneDigits(raw);
  if (normalized.length < 6 || typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const bytes = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256Hex(digits: string): Promise<string> {
  if (digits.length < 6 || typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const bytes = new TextEncoder().encode(digits);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getCandidatePhoneHashes(raw: string): Promise<string[]> {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  const digits = normalizePhoneDigits(cleaned);
  if (digits.length < 6) return [];

  const candidates = new Set<string>([digits]);
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    const localRest = digits.slice(1);
    candidates.add(`213${localRest}`);
    candidates.add(`33${localRest}`);
    candidates.add(`1${localRest}`);
  } else if (!digits.startsWith('0') && digits.length === 9) {
    candidates.add(`213${digits}`);
    candidates.add(`33${digits}`);
    candidates.add(`0${digits}`);
  }

  const hashes = await Promise.all(Array.from(candidates).slice(0, 10).map((d) => sha256Hex(d)));
  return Array.from(new Set(hashes.filter(Boolean)));
}

export function normalizeEmailAddress(raw: string): string {
  return raw.trim().toLowerCase().slice(0, VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH);
}

export function isValidEmailLookup(raw: string): boolean {
  const normalized = normalizeEmailAddress(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

export async function hashEmailAddress(raw: string): Promise<string> {
  const normalized = normalizeEmailAddress(raw);
  if (!isValidEmailLookup(normalized) || typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const bytes = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function isSafePreviewImageType(mimeType?: string): boolean {
  return Boolean(
    mimeType &&
      ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(
        mimeType.toLowerCase()
      )
  );
}

export function isSafeWallpaperDataUrl(dataUrl?: string): boolean {
  if (typeof dataUrl !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(dataUrl.trim());
}

export function isSafeDataAttachmentUrl(dataUrl?: string, mimeType?: string): boolean {
  if (typeof dataUrl !== 'string') return false;
  const trimmed = dataUrl.trim();
  if (!trimmed || trimmed.length > VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH) {
    return false;
  }
  const match = /^data:([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)(;[a-z0-9=._-]+)*,/i.exec(trimmed);
  if (!match) return false;
  const embeddedMime = match[1].toLowerCase();
  if (
    BLOCKED_ATTACHMENT_TYPES.has(embeddedMime) ||
    embeddedMime === 'application/xhtml+xml' ||
    embeddedMime === 'text/xml' ||
    embeddedMime === 'application/xml'
  ) {
    return false;
  }
  if (mimeType && BLOCKED_ATTACHMENT_TYPES.has(mimeType.toLowerCase())) {
    return false;
  }
  return true;
}

export function sanitizeDownloadFilename(name?: string): string {
  const cleaned = (name ?? '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  return cleaned.slice(0, VALIDATION_CONSTANTS.ATTACHMENT_NAME_MAX_LENGTH) || 'fichier';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToAttachment(file: File): Promise<MessageAttachment> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Impossible de traiter cette image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const mime = 'image/webp';
      let dataUrl = '';
      for (const quality of [0.82, 0.66, 0.5, 0.36]) {
        dataUrl = canvas.toDataURL(mime, quality);
        if (dataUrl.length <= VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH) {
          break;
        }
      }

      if (dataUrl.length > VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH) {
        // Fallback scale down once more
        canvas.width = Math.max(1, Math.round(targetW * 0.6));
        canvas.height = Math.max(1, Math.round(targetH * 0.6));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      }

      if (dataUrl.length > VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH) {
        reject(new Error("L'image reste trop volumineuse après compression (max 300 Ko)."));
        return;
      }

      const base64Part = dataUrl.split(',')[1] ?? '';
      const estimatedBytes = Math.min(
        VALIDATION_CONSTANTS.ATTACHMENT_SIZE_MAX,
        Math.max(1, Math.floor((base64Part.length * 3) / 4))
      );
      const actualMime = dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/webp';

      resolve({
        attachmentName: sanitizeString(file.name || 'image.webp', VALIDATION_CONSTANTS.ATTACHMENT_NAME_MAX_LENGTH),
        attachmentType: actualMime,
        attachmentSize: estimatedBytes,
        attachmentData: dataUrl,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Format image non pris en charge.'));
    };
    img.src = objectUrl;
  });
}

export async function prepareFileAttachment(file: File): Promise<MessageAttachment> {
  const rawType = (file.type || 'application/octet-stream').toLowerCase().slice(0, VALIDATION_CONSTANTS.ATTACHMENT_TYPE_MAX_LENGTH);
  if (BLOCKED_ATTACHMENT_TYPES.has(rawType)) {
    throw new Error('Ce type de fichier exécutable ou script est bloqué par sécurité.');
  }

  if (rawType.startsWith('image/') && rawType !== 'image/gif') {
    return compressImageToAttachment(file);
  }

  if (file.size <= 0) {
    throw new Error('Le fichier sélectionné est vide.');
  }
  if (file.size > VALIDATION_CONSTANTS.ATTACHMENT_SIZE_MAX) {
    throw new Error(
      `Fichier trop volumineux (${formatFileSize(file.size)}). Limite : 290 Ko pour les documents (les photos sont compressées automatiquement).`
    );
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (dataUrl.length > VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH) {
    throw new Error('Le fichier encodé dépasse la limite autorisée (420 Ko).');
  }

  return {
    attachmentName: sanitizeString(file.name || 'fichier', VALIDATION_CONSTANTS.ATTACHMENT_NAME_MAX_LENGTH) || 'fichier',
    attachmentType: rawType || 'application/octet-stream',
    attachmentSize: file.size,
    attachmentData: dataUrl,
  };
}
