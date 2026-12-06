import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLanguage } from '../services/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { t } = useLanguage();

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[40px] px-3 py-2 text-xs font-semibold text-sky-100 bg-sky-700/80 hover:bg-sky-600 border border-sky-500/60 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-left'
            : 'w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-600/80 hover:bg-sky-500 border border-sky-400/50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{t('Mobil Uygulamayı Yükle', 'Install Mobile App')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'min-h-[40px] px-3 py-2 text-xs font-semibold text-sky-100 bg-sky-950/60 hover:bg-sky-900/70 border border-sky-700/60 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-left'
              : 'w-full min-h-[40px] py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer'
          }
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>{t('iOS’a Yükle', 'Install on iOS')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 pointer-events-auto">
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl text-slate-100">
              <h3 className="text-base font-bold">
                {t('iPhone / iPad’e Yükle', 'Install on iPhone / iPad')}
              </h3>
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                {t(
                  <>
                    1. Safari araç çubuğundaki <strong>Paylaş</strong> düğmesine dokunun.
                    <br />
                    2. Aşağı kaydırın ve <strong>Ana Ekrana Ekle</strong> seçeneğine dokunun.
                  </>,
                  <>
                    1. Tap the <strong>Share</strong> button in the Safari toolbar.
                    <br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {t('Kapat', 'Close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();
  if (isOnline) return null;

  return (
    <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-amber-600/95 border border-amber-300/60 px-3 py-1 text-[11px] font-semibold text-white shadow-lg pointer-events-none">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      {t('Çevrimdışı Mod — Yerel olarak kaydedildi', 'Offline Mode — Saved locally')}
    </div>
  );
};
