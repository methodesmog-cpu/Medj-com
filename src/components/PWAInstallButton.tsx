import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  HelpCircle,
  Monitor,
  Smartphone,
  TabletSmartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { usePWAInstall, type DevicePlatform } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  alwaysShowGuide?: boolean;
  showGuideTrigger?: boolean;
}

export function PWAInstallButton({
  compact = false,
  alwaysShowGuide = false,
  showGuideTrigger = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState<DevicePlatform>(platform);
  const [linkCopied, setLinkCopied] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(platform);
  }, [platform]);

  if (isInstalled && !alwaysShowGuide) {
    return null;
  }

  const handlePrimaryInstall = async () => {
    setInstallFeedback(null);
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowModal(true);
      }
      return;
    }
    setShowModal(true);
  };

  const handleModalInstallClick = async () => {
    setInstallFeedback(null);
    if (isInstalled) {
      setInstallFeedback(t.installAlreadyInstalled);
      return;
    }
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setShowModal(false);
        return;
      }
    }
    const activeStepHint =
      activeTab === 'ios'
        ? t.installStep2
        : activeTab === 'android'
        ? t.installAndroidStep2
        : t.installDesktopStep2;
    setInstallFeedback(`${t.installManualBrowserHint} ${activeStepHint}`);
  };

  const handleCopyLink = () => {
    const appUrl = `${window.location.origin}${window.location.pathname}`;
    void navigator.clipboard?.writeText(appUrl).then(() => {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    });
  };

  const stepsByPlatform: Record<DevicePlatform, readonly string[]> = {
    android: [t.installAndroidStep1, t.installAndroidStep2, t.installAndroidStep3],
    ios: [t.installStep1, t.installStep2, t.installStep3],
    desktop: [t.installDesktopStep1, t.installDesktopStep2, t.installDesktopStep3],
  };

  const modal = showModal
    ? createPortal(
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-modal-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <h3
                  id="pwa-install-modal-title"
                  className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  {t.installModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label={t.close}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.installModalSubtitle}
              </p>

              {/* Device Selector Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#090D16] rounded-xl">
                {(
                  [
                    { id: 'android', label: t.installTabAndroid, Icon: Smartphone },
                    { id: 'ios', label: t.installTabIos, Icon: TabletSmartphone },
                    { id: 'desktop', label: t.installTabDesktop, Icon: Monitor },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setInstallFeedback(null);
                      }}
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#162033] text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Numbered Steps for Selected Device */}
              <ol className="space-y-2.5">
                {stepsByPlatform[activeTab].map((stepText, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200/80 dark:border-slate-800/80"
                  >
                    <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 font-mono-tabular">
                      {idx + 1}
                    </span>
                    <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {stepText}
                    </span>
                  </li>
                ))}
              </ol>

              {installFeedback && (
                <div className="p-3 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/45 border border-indigo-200/80 dark:border-indigo-900/70 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                  {installFeedback}
                </div>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {t.installLinkCopied}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t.installCopyLink}</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={() => void handleModalInstallClick()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t.installApp}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                >
                  {t.understood}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  if (compact) {
    return (
      <>
        <div className="inline-flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handlePrimaryInstall()}
            title={t.installApp}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>{t.installApp}</span>
          </button>
          {showGuideTrigger && (
            <button
              type="button"
              onClick={() => setShowModal(true)}
              title={t.installGuideBtn}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>{t.installGuideBtn}</span>
            </button>
          )}
        </div>
        {modal}
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handlePrimaryInstall()}
          title={t.installApp}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{t.installApp}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          title={t.installGuideBtn}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>{t.installGuideBtn}</span>
        </button>
      </div>
      {modal}
    </>
  );
}
