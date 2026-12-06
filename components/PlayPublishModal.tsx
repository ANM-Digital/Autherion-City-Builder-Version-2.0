import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Play,
  RotateCcw,
  Save,
  Smartphone,
  X,
} from 'lucide-react';
import { adService } from '../services/ads';
import { GOOGLE_TEST_ADMOB_IDS } from '../services/ads/admobConfig';
import { billingService } from '../services/billing';

interface PlayPublishModalProps {
  onClose: () => void;
  onTestAd?: () => void;
}

interface PublishCheckResponse {
  packageName: string;
  admobEmail: string;
  hasPublisherId: boolean;
  hasSha256Fingerprint: boolean;
  privacyPolicyPath: string;
  assetLinksPath: string;
  appAdsTxtPath: string;
}

export const PlayPublishModal: React.FC<PlayPublishModalProps> = ({
  onClose,
  onTestAd,
}) => {
  const [config, setConfig] = useState(() => adService.getAdMobConfig());
  const [serverCheck, setServerCheck] = useState<PublishCheckResponse | null>(
    null
  );
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [manifestOk, setManifestOk] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/publish-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServerCheck(data);
      })
      .catch(() => null);

    fetch('/manifest.webmanifest')
      .then((r) => setManifestOk(r.ok))
      .catch(() => setManifestOk(false));
  }, []);

  const isTestIds = adService.isUsingTestIds();
  const runtimeMode = adService.getAdMobRuntimeMode();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = adService.updateAdMobConfig(config);
    setConfig(updated);
    setSavedBanner('AdMob yapılandırması bu cihaz için kaydedildi.');
    window.setTimeout(() => setSavedBanner(null), 4000);
  };

  const handleResetTestIds = () => {
    const updated = adService.updateAdMobConfig({
      appId: GOOGLE_TEST_ADMOB_IDS.appId,
      rewardedAdUnitId: GOOGLE_TEST_ADMOB_IDS.rewarded,
      interstitialAdUnitId: GOOGLE_TEST_ADMOB_IDS.interstitial,
      bannerAdUnitId: GOOGLE_TEST_ADMOB_IDS.banner,
    });
    setConfig(updated);
    setSavedBanner('Resmi Google AdMob Android Test Kimlikleri geri yüklendi.');
    window.setTimeout(() => setSavedBanner(null), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/85 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-100 truncate">
                Google Play ve AdMob Hazırlığı
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Hesap: {config.accountEmail} · Paket: {config.packageName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto no-scrollbar space-y-5">
          {savedBanner && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-600/50 text-emerald-200 text-xs font-medium">
              {savedBanner}
            </div>
          )}

          {/* Checklist */}
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Yayın Hazırlık Kontrol Listesi
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    manifestOk ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span>
                  PWA Manifest ve Service Worker{' '}
                  {manifestOk ? '(Hazır)' : '(Derlemeyi kontrol et)'}
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>
                  Gizlilik Politikası:{' '}
                  <a
                    href="/privacy-policy"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 underline"
                  >
                    /privacy-policy
                  </a>
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-200">
                {serverCheck?.hasSha256Fingerprint ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                )}
                <span>
                  Varlık Bağlantıları{' '}
                  <a
                    href="/.well-known/assetlinks.json"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 underline"
                  >
                    /.well-known/assetlinks.json
                  </a>
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-200">
                {serverCheck?.hasPublisherId || config.publisherId ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                )}
                <span>
                  AdMob{' '}
                  <a
                    href="/app-ads.txt"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 underline"
                  >
                    /app-ads.txt
                  </a>
                </span>
              </div>

              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Reklam Sağlayıcı: {adService.getActiveProviderName()} ({runtimeMode})</span>
              </div>

              <div className="flex items-center gap-2 text-slate-200">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Ödeme: {billingService.getActiveProviderName()}</span>
              </div>
            </div>
          </div>

          {/* AdMob Account & Unit IDs Form */}
          <form onSubmit={handleSave} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Google AdMob Kimlikleri
                </h3>
                <p className="text-[11px] text-slate-400">
                  {isTestIds
                    ? 'Şu anda Google Android Test Kimlikleri kullanılıyor (test için güvenli). .aab yüklemeden önce apps.admob.com üzerinden canlı kimlikleri yapıştırın.'
                    : 'Canlı AdMob üretim birim kimlikleri yapılandırıldı.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetTestIds}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Test Kimliklerini Kullan
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  AdMob Hesap E-postası
                </span>
                <input
                  type="email"
                  value={config.accountEmail}
                  onChange={(e) =>
                    setConfig({ ...config, accountEmail: e.target.value })
                  }
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  Android Paket Adı
                </span>
                <input
                  type="text"
                  value={config.packageName}
                  onChange={(e) =>
                    setConfig({ ...config, packageName: e.target.value })
                  }
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  AdMob Uygulama Kimliği (~)
                </span>
                <input
                  type="text"
                  value={config.appId}
                  onChange={(e) => {
                    const nextAppId = e.target.value;
                    const pubMatch = nextAppId.match(/ca-app-(pub-\d+)/);
                    setConfig({
                      ...config,
                      appId: nextAppId,
                      publisherId:
                        !config.publisherId && pubMatch
                          ? pubMatch[1]
                          : config.publisherId,
                    });
                  }}
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  Ödüllü Reklam Birim Kimliği (/)
                </span>
                <input
                  type="text"
                  value={config.rewardedAdUnitId}
                  onChange={(e) =>
                    setConfig({ ...config, rewardedAdUnitId: e.target.value })
                  }
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  Geçiş Reklamı Birim Kimliği (/)
                </span>
                <input
                  type="text"
                  value={config.interstitialAdUnitId}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      interstitialAdUnitId: e.target.value,
                    })
                  }
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400 font-semibold">
                  Banner Reklam Birim Kimliği (/)
                </span>
                <input
                  type="text"
                  value={config.bannerAdUnitId}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      bannerAdUnitId: e.target.value,
                    })
                  }
                  placeholder="ca-app-pub-XXXXXXXXXXXXXXXX/BBBBBBBBBB"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="text-slate-400 font-semibold">
                  AdMob Yayıncı Kimliği (app-ads.txt için)
                </span>
                <input
                  type="text"
                  value={config.publisherId}
                  onChange={(e) =>
                    setConfig({ ...config, publisherId: e.target.value })
                  }
                  placeholder="pub-XXXXXXXXXXXXXXXX"
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs outline-none focus:border-cyan-500"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                AdMob Ayarlarını Kaydet
              </button>
              {onTestAd && (
                <button
                  type="button"
                  onClick={onTestAd}
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  AdMob Ödüllü Reklamı Test Et
                </button>
              )}
            </div>
          </form>

          {/* Next Steps for Google Play Console */}
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 space-y-2 text-[11px] text-slate-300 leading-relaxed">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100">
                AUTHERION Google AdMob ve Play Console’a nasıl bağlanır?
              </div>
              <a
                href="https://admob.google.com/v2/home"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 underline"
              >
                admob.google.com’u Aç
              </a>
            </div>
            <p>
              1. <span className="font-mono text-sky-300">admob.google.com</span>{' '}
              panonuzda (<span className="font-mono text-emerald-300">{config.accountEmail}</span>),{' '}
              <span className="font-semibold text-slate-100">Uygulamalar → Uygulama Ekle → Android</span>{' '}
              bölümüne gidin, uygulama adı olarak <span className="font-semibold text-slate-100">AUTHERION</span> (paket{' '}
              <span className="font-mono">{config.packageName}</span>) girin, Ödüllü + Geçiş reklam birimleri oluşturun ve bu kimlikleri yukarıya yapıştırın.
            </p>
            <p>
              2. <span className="font-mono">@capacitor-community/admob</span> içeren Capacitor Android projesi (<span className="font-mono">android/</span>) hazır. Yerelde (JDK 21 + Android SDK ile){' '}
              <span className="font-mono text-amber-200">npm run apk:build</span> çalıştırın,{' '}
              <span className="font-mono">.github/workflows/build-android.yml</span> üzerinden otomatik{' '}
              <span className="font-mono">app-debug.apk</span> üretmek için GitHub’a gönderin veya imzalı <span className="font-mono">.aab</span> dışa aktarmak için <span className="font-mono">android/</span> klasörünü Android Studio’da açın.
            </p>
            <p>
              3. Mağaza kaydınızın otomatik doğrulanması için barındırılan ortamınızda <span className="font-mono">ADMOB_PUBLISHER_ID</span> ve{' '}
              <span className="font-mono">PLAY_SHA256_FINGERPRINT</span> değerlerini ayarlayın; böylece <span className="font-mono">/app-ads.txt</span>{' '}
              ve <span className="font-mono">/.well-known/assetlinks.json</span> otomatik olarak doğrulanır.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
