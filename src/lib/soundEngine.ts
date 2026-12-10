export type SoundPresetId = 'cristal' | 'goutte' | 'carillon' | 'impulsion' | 'silencieux';

export interface SoundPreferences {
  preset: SoundPresetId;
  soundOnSend: boolean;
  soundOnReceive: boolean;
  vibrateOnReceive: boolean;
  volume: number;
  browserNotifications: boolean;
}

export interface SoundPresetOption {
  id: SoundPresetId;
  label: string;
  description: string;
}

export const SOUND_PRESETS: readonly SoundPresetOption[] = [
  { id: 'cristal', label: 'Cristal', description: 'Tonalité claire et moderne' },
  { id: 'goutte', label: "Goutte d'eau", description: 'Bulle douce et discrète' },
  { id: 'carillon', label: 'Carillon', description: 'Accord harmonique chaleureux' },
  { id: 'impulsion', label: 'Impulsion', description: 'Bip net et professionnel' },
  { id: 'silencieux', label: 'Silencieux', description: 'Couper tous les sons' },
];

const STORAGE_KEY = 'medjcom_sound_prefs_v1';

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  preset: 'cristal',
  soundOnSend: true,
  soundOnReceive: true,
  vibrateOnReceive: true,
  volume: 0.8,
  browserNotifications: false,
};

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

async function ensureAudioResumed(): Promise<AudioContext | null> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Autoplay blocked until next user gesture
    }
  }
  return ctx;
}

/**
 * Unlocks Web Audio on first user interaction so incoming receive chimes
 * play reliably on iOS Safari and Android Chrome even before sending a message.
 */
export function initAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleGesture = () => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        audioUnlocked = true;
      }).catch(() => {});
    } else {
      audioUnlocked = true;
    }

    if (!audioUnlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {
        // Ignore
      }
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('touchstart', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', handleGesture);
    window.removeEventListener('touchstart', handleGesture);
    window.removeEventListener('keydown', handleGesture);
  };
}

export function loadSoundPrefs(): SoundPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SOUND_PREFS;
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    const validPreset = SOUND_PRESETS.some((p) => p.id === parsed.preset)
      ? (parsed.preset as SoundPresetId)
      : DEFAULT_SOUND_PREFS.preset;
    return {
      preset: validPreset,
      soundOnSend: typeof parsed.soundOnSend === 'boolean' ? parsed.soundOnSend : true,
      soundOnReceive: typeof parsed.soundOnReceive === 'boolean' ? parsed.soundOnReceive : true,
      vibrateOnReceive:
        typeof parsed.vibrateOnReceive === 'boolean' ? parsed.vibrateOnReceive : true,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0.1 && parsed.volume <= 1
          ? parsed.volume
          : DEFAULT_SOUND_PREFS.volume,
      browserNotifications:
        typeof parsed.browserNotifications === 'boolean' ? parsed.browserNotifications : false,
    };
  } catch {
    return DEFAULT_SOUND_PREFS;
  }
}

export function saveSoundPrefs(prefs: SoundPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
) {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.025);
}

export function triggerHapticReceive(prefs: SoundPreferences): void {
  if (!prefs.vibrateOnReceive || prefs.preset === 'silencieux') return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([35, 35, 55]);
    } catch {
      // Ignore on unsupported platforms
    }
  }
}

export function playMessageSound(
  direction: 'send' | 'receive',
  prefs: SoundPreferences,
  forcePreview = false
): void {
  if (prefs.preset === 'silencieux') return;
  if (!forcePreview) {
    if (direction === 'send' && !prefs.soundOnSend) return;
    if (direction === 'receive' && !prefs.soundOnReceive) return;
  }

  if (direction === 'receive' && !forcePreview) {
    triggerHapticReceive(prefs);
  }

  void ensureAudioResumed().then((ctx) => {
    if (!ctx || ctx.state !== 'running') return;

    const amp = 0.24 * prefs.volume;

    if (direction === 'send') {
      switch (prefs.preset) {
        case 'cristal':
          playTone(ctx, 520, 880, 0, 0.09, amp, 'sine');
          playTone(ctx, 1046, 1174, 0.045, 0.08, amp * 0.55, 'sine');
          break;
        case 'goutte':
          playTone(ctx, 420, 790, 0, 0.09, amp, 'sine');
          break;
        case 'carillon':
          playTone(ctx, 523.25, 523.25, 0, 0.075, amp * 0.85, 'triangle');
          playTone(ctx, 659.25, 659.25, 0.055, 0.1, amp * 0.9, 'triangle');
          break;
        case 'impulsion':
          playTone(ctx, 780, 920, 0, 0.065, amp * 0.9, 'sine');
          break;
      }
      return;
    }

    // Receive notification chime
    switch (prefs.preset) {
      case 'cristal':
        playTone(ctx, 659.25, 659.25, 0, 0.12, amp, 'sine');
        playTone(ctx, 987.77, 987.77, 0.095, 0.18, amp * 0.95, 'sine');
        break;
      case 'goutte':
        playTone(ctx, 480, 760, 0, 0.08, amp, 'sine');
        playTone(ctx, 680, 980, 0.085, 0.11, amp * 0.9, 'sine');
        break;
      case 'carillon':
        playTone(ctx, 523.25, 523.25, 0, 0.13, amp * 0.85, 'triangle');
        playTone(ctx, 659.25, 659.25, 0.08, 0.14, amp * 0.85, 'triangle');
        playTone(ctx, 783.99, 783.99, 0.16, 0.2, amp * 0.9, 'triangle');
        break;
      case 'impulsion':
        playTone(ctx, 740, 740, 0, 0.07, amp, 'sine');
        playTone(ctx, 932, 932, 0.095, 0.09, amp, 'sine');
        break;
    }
  });
}

export async function requestBrowserNotifications(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission === 'denied') {
    return false;
  }
  const result = await Notification.requestPermission();
  return result === 'granted';
}

export function triggerBrowserNotification(
  title: string,
  body: string,
  onClick?: () => void
): void {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted' ||
    !document.hidden
  ) {
    return;
  }

  const options: NotificationOptions = {
    body: body || 'Nouveau message reçu',
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
    tag: 'medj-com-message',
  };

  // Prefer Service Worker notification on mobile PWAs where window.Notification constructor throws
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, options))
      .catch(() => {
        showDirectNotification(title, options, onClick);
      });
    return;
  }

  showDirectNotification(title, options, onClick);
}

function showDirectNotification(
  title: string,
  options: NotificationOptions,
  onClick?: () => void
): void {
  try {
    const notif = new Notification(title, options);
    if (onClick) {
      notif.onclick = () => {
        window.focus();
        onClick();
        notif.close();
      };
    }
  } catch {
    // Ignore environments where direct Notification constructor is restricted
  }
}
