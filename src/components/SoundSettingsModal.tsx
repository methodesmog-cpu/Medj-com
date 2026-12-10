import { useState } from 'react';
import { Bell, Check, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  playMessageSound,
  requestBrowserNotifications,
  SOUND_PRESETS,
  type SoundPreferences,
  type SoundPresetId,
} from '../lib/soundEngine';

interface SoundSettingsModalProps {
  prefs: SoundPreferences;
  onChangePrefs: (next: SoundPreferences) => void;
  onClose: () => void;
}

export function SoundSettingsModal({
  prefs,
  onChangePrefs,
  onClose,
}: SoundSettingsModalProps) {
  const { t } = useLanguage();
  const [notifNotice, setNotifNotice] = useState<string | null>(null);

  const presetLabels: Record<SoundPresetId, { label: string; desc: string }> = {
    cristal: { label: t.presetCristal, desc: t.presetCristalDesc },
    goutte: { label: t.presetGoutte, desc: t.presetGoutteDesc },
    carillon: { label: t.presetCarillon, desc: t.presetCarillonDesc },
    impulsion: { label: t.presetImpulsion, desc: t.presetImpulsionDesc },
    silencieux: { label: t.presetSilencieux, desc: t.presetSilencieuxDesc },
  };

  const update = (patch: Partial<SoundPreferences>) => {
    onChangePrefs({ ...prefs, ...patch });
  };

  const handleSelectPreset = (id: SoundPresetId) => {
    const next = { ...prefs, preset: id };
    onChangePrefs(next);
    if (id !== 'silencieux') {
      playMessageSound('receive', next, true);
    }
  };

  const handleToggleBrowserNotifs = async (enabled: boolean) => {
    setNotifNotice(null);
    if (!enabled) {
      update({ browserNotifications: false });
      return;
    }
    const granted = await requestBrowserNotifications();
    if (granted) {
      update({ browserNotifications: true });
    } else {
      update({ browserNotifications: false });
      setNotifNotice(t.notifDeniedNotice);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[90dvh]">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {prefs.preset === 'silencieux' ? (
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            )}
            <h2
              id="sound-modal-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              {t.soundsAndNotifs}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 flex-1 overflow-y-auto">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.soundChoice}
              </span>
              {prefs.preset !== 'silencieux' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playMessageSound('send', prefs, true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950 transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>{t.previewSend}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => playMessageSound('receive', prefs, true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950 transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>{t.previewReceive}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {SOUND_PRESETS.map((preset) => {
                const selected = prefs.preset === preset.id;
                const copy = presetLabels[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                      selected
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          selected
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {copy.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {copy.desc}
                      </p>
                    </div>
                    {selected && (
                      <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {prefs.preset !== 'silencieux' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="sound-volume"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.soundVolume}
                </label>
                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                  {Math.round(prefs.volume * 100)} %
                </span>
              </div>
              <input
                id="sound-volume"
                type="range"
                min={0.1}
                max={1}
                step={0.1}
                value={prefs.volume}
                onChange={(e) => update({ volume: parseFloat(e.target.value) })}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">
                  {t.soundOnSendTitle}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {t.soundOnSendDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.soundOnSend}
                onChange={(e) => update({ soundOnSend: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">
                  {t.soundOnReceiveTitle}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {t.soundOnReceiveDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.soundOnReceive}
                onChange={(e) => update({ soundOnReceive: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">
                  {t.vibrateOnReceiveTitle}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {t.vibrateOnReceiveDesc}
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.vibrateOnReceive}
                onChange={(e) => update({ vibrateOnReceive: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    {t.browserNotifTitle}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {t.browserNotifDesc}
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={prefs.browserNotifications}
                onChange={(e) => void handleToggleBrowserNotifs(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0"
              />
            </label>

            {notifNotice && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{notifNotice}</p>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
          >
            {t.done}
          </button>
        </div>
      </div>
    </div>
  );
}
