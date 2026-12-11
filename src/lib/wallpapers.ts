export type WallpaperPresetId = 'sahara' | 'night' | 'ocean' | 'emerald';
export type WallpaperId = 'default' | WallpaperPresetId | 'custom';

export interface WallpaperPref {
  id: WallpaperId;
  customDataUrl?: string;
}

export interface WallpaperOption {
  id: WallpaperPresetId;
  src: string;
  labelKey: 'wallpaperSahara' | 'wallpaperNight' | 'wallpaperOcean' | 'wallpaperEmerald';
}

export const WALLPAPER_OPTIONS: readonly WallpaperOption[] = [
  { id: 'sahara', src: './wallpapers/sahara.jpg', labelKey: 'wallpaperSahara' },
  { id: 'night', src: './wallpapers/night.jpg', labelKey: 'wallpaperNight' },
  { id: 'ocean', src: './wallpapers/ocean.jpg', labelKey: 'wallpaperOcean' },
  { id: 'emerald', src: './wallpapers/emerald.jpg', labelKey: 'wallpaperEmerald' },
];

const STORAGE_KEY = 'medjcom_wallpaper_v1';

export function loadWallpaperPref(): WallpaperPref {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { id: 'default' };
    const parsed = JSON.parse(raw) as Partial<WallpaperPref>;
    if (
      parsed.id === 'sahara' ||
      parsed.id === 'night' ||
      parsed.id === 'ocean' ||
      parsed.id === 'emerald'
    ) {
      return { id: parsed.id, customDataUrl: parsed.customDataUrl };
    }
    if (
      parsed.id === 'custom' &&
      typeof parsed.customDataUrl === 'string' &&
      parsed.customDataUrl.startsWith('data:image/')
    ) {
      return { id: 'custom', customDataUrl: parsed.customDataUrl };
    }
    return {
      id: 'default',
      customDataUrl:
        typeof parsed.customDataUrl === 'string' && parsed.customDataUrl.startsWith('data:image/')
          ? parsed.customDataUrl
          : undefined,
    };
  } catch {
    return { id: 'default' };
  }
}

export function saveWallpaperPref(pref: WallpaperPref): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resolveWallpaperUrl(pref: WallpaperPref): string | null {
  if (pref.id === 'default') return null;
  if (pref.id === 'custom') {
    return pref.customDataUrl && pref.customDataUrl.startsWith('data:image/')
      ? pref.customDataUrl
      : null;
  }
  const match = WALLPAPER_OPTIONS.find((opt) => opt.id === pref.id);
  return match ? match.src : null;
}

export function prepareWallpaperImage(file: File): Promise<string> {
  const rawType = (file.type || '').toLowerCase();
  if (!rawType.startsWith('image/') || rawType === 'image/svg+xml') {
    return Promise.reject(new Error('Format image non pris en charge.'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1440;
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

      let dataUrl = '';
      for (const quality of [0.8, 0.65, 0.5]) {
        dataUrl = canvas.toDataURL('image/webp', quality);
        if (dataUrl.length <= 650000) {
          break;
        }
      }

      if (dataUrl.length > 650000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      }

      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Format image non pris en charge.'));
    };
    img.src = objectUrl;
  });
}
