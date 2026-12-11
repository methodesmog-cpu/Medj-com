import React, { useRef, useState } from 'react';
import { Check, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  prepareWallpaperImage,
  WALLPAPER_OPTIONS,
  type WallpaperPref,
} from '../lib/wallpapers';

interface WallpaperModalProps {
  pref: WallpaperPref;
  onChangePref: (next: WallpaperPref) => void;
  onClose: () => void;
}

export function WallpaperModal({ pref, onChangePref, onClose }: WallpaperModalProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const dataUrl = await prepareWallpaperImage(file);
      onChangePref({ id: 'custom', customDataUrl: dataUrl });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.attachFailed);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallpaper-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90dvh]">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="wallpaper-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-white truncate"
              >
                {t.wallpaperModalTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t.wallpaperModalSubtitle}
              </p>
            </div>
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

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleUploadFile(e)}
            className="hidden"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {/* Default solid/subtle theme background */}
            <button
              type="button"
              onClick={() => onChangePref({ ...pref, id: 'default' })}
              className={`group relative rounded-xl overflow-hidden border text-start transition-all cursor-pointer ${
                pref.id === 'default'
                  ? 'border-indigo-600 ring-2 ring-indigo-600/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              <div className="h-24 w-full bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50 dark:from-[#090D16] dark:via-[#0F1623] dark:to-[#131C31] flex items-center justify-center">
                <div className="w-16 space-y-1.5 opacity-80">
                  <div className="h-2.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <div className="h-2.5 w-12 ms-auto rounded-full bg-indigo-500" />
                </div>
              </div>
              <div className="px-2.5 py-2 bg-white dark:bg-slate-900 flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  {t.wallpaperDefault}
                </span>
                {pref.id === 'default' && (
                  <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
            </button>

            {/* Preset wallpapers */}
            {WALLPAPER_OPTIONS.map((opt) => {
              const selected = pref.id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangePref({ ...pref, id: opt.id })}
                  className={`group relative rounded-xl overflow-hidden border text-start transition-all cursor-pointer ${
                    selected
                      ? 'border-indigo-600 ring-2 ring-indigo-600/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  <div className="h-24 w-full relative overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <img
                      src={opt.src}
                      alt={t[opt.labelKey]}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="px-2.5 py-2 bg-white dark:bg-slate-900 flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {t[opt.labelKey]}
                    </span>
                    {selected && (
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            {/* Custom uploaded wallpaper */}
            {pref.customDataUrl ? (
              <div
                className={`relative rounded-xl overflow-hidden border text-start transition-all ${
                  pref.id === 'custom'
                    ? 'border-indigo-600 ring-2 ring-indigo-600/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onChangePref({ ...pref, id: 'custom' })}
                  className="w-full text-start cursor-pointer"
                >
                  <div className="h-24 w-full relative overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <img
                      src={pref.customDataUrl}
                      alt={t.wallpaperCustomTitle}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-2.5 py-2 bg-white dark:bg-slate-900 flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {t.wallpaperCustomTitle}
                    </span>
                    {pref.id === 'custom' && (
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangePref({
                      id: pref.id === 'custom' ? 'default' : pref.id,
                      customDataUrl: undefined,
                    })
                  }
                  title={t.wallpaperRemoveCustom}
                  aria-label={t.wallpaperRemoveCustom}
                  className="absolute top-1.5 end-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white hover:bg-red-600 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col items-center justify-center gap-2 p-3 min-h-[128px] text-center transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {uploading ? t.preparingFile : t.wallpaperCustomUpload}
                </span>
              </button>
            )}
          </div>

          {pref.customDataUrl && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/70 rounded-xl transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? t.preparingFile : t.wallpaperCustomUpload}</span>
            </button>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors cursor-pointer"
          >
            {t.done}
          </button>
        </div>
      </div>
    </div>
  );
}
