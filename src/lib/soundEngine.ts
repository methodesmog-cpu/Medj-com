export type SoundPresetId = 'cristal' | 'goutte' | 'carillon' | 'impulsion' | 'silencieux';

export interface SoundPreferences {
  preset: SoundPresetId;
  soundOnSend: boolean;
  soundOnReceive: boolean;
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
  volume: 0.7,
  browserNotifications: false,
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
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
  osc.stop(start + duration + 0.02);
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

  const ctx = getAudioContext();
  if (!ctx) return;

  const amp = 0.16 * prefs.volume;

  if (direction === 'send') {
    switch (prefs.preset) {
      case 'cristal':
        playTone(ctx, 587, 880, 0, 0.09, amp, 'sine');
        break;
      case 'goutte':
        playTone(ctx, 420, 760, 0, 0.08, amp, 'sine');
        break;
      case 'carillon':
        playTone(ctx, 523.25, 523.25, 0, 0.07, amp * 0.85, 'triangle');
        playTone(ctx, 659.25, 659.25, 0.055, 0.09, amp * 0.9, 'triangle');
        break;
      case 'impulsion':
        playTone(ctx, 780, 720, 0, 0.055, amp * 0.9, 'sine');
        break;
    }
    return;
  }

  // Receive sound
  switch (prefs.preset) {
    case 'cristal':
      playTone(ctx, 659.25, 659.25, 0, 0.11, amp, 'sine');
      playTone(ctx, 987.77, 987.77, 0.09, 0.16, amp * 0.95, 'sine');
      break;
    case 'goutte':
      playTone(ctx, 480, 760, 0, 0.07, amp, 'sine');
      playTone(ctx, 660, 920, 0.08, 0.09, amp * 0.85, 'sine');
      break;
    case 'carillon':
      playTone(ctx, 523.25, 523.25, 0, 0.12, amp * 0.85, 'triangle');
      playTone(ctx, 659.25, 659.25, 0.075, 0.13, amp * 0.85, 'triangle');
      playTone(ctx, 783.99, 783.99, 0.15, 0.18, amp * 0.9, 'triangle');
      break;
    case 'impulsion':
      playTone(ctx, 720, 720, 0, 0.06, amp, 'sine');
      playTone(ctx, 880, 880, 0.09, 0.08, amp, 'sine');
      break;
  }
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
  try {
    const notif = new Notification(title, {
      body: body || 'Nouveau message reçu',
      icon: './pwa-192x192.png',
      tag: 'medj-com-message',
    });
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
