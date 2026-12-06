/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { Globe, HardDrive, Lock, Users } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../services/i18n';

interface StartScreenProps {
  onStart: (aiEnabled: boolean) => void;
  onResume?: () => void;
  onOpenMultiplayer?: () => void;
  multiplayerDisabled?: boolean;
  hasSave?: boolean;
}

const StartScreen: React.FC<StartScreenProps> = ({
  onStart,
  onResume,
  onOpenMultiplayer,
  multiplayerDisabled = false,
  hasSave = false,
}) => {
  const [aiEnabled, setAiEnabled] = useState(true);
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center z-50 text-white font-sans p-3 sm:p-6 bg-black/30 backdrop-blur-sm transition-all duration-1000">
      <div className="max-w-md w-full max-h-[92dvh] overflow-y-auto no-scrollbar bg-slate-900/90 p-5 sm:p-8 rounded-2xl border border-slate-700 shadow-2xl backdrop-blur-xl relative animate-fade-in">
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10">
          <h1 className="text-3xl sm:text-5xl font-black mb-1.5 sm:mb-2 bg-gradient-to-br from-white via-cyan-200 to-blue-400 bg-clip-text text-transparent tracking-tight">
            AUTHERION
          </h1>
          <p className="text-slate-200 mb-5 sm:mb-6 text-sm font-semibold uppercase tracking-widest">
            {t('İzometrik Şehir Kurma Oyunu', 'Isometric City Builder')}
          </p>

          {/* Language Changer Toggle */}
          <div className="bg-slate-800/70 px-4 py-3.5 rounded-xl border border-slate-700 mb-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="font-bold text-sm text-white whitespace-nowrap">
                {t('Dil', 'Language')}
              </span>
            </div>
            <div
              className="flex items-center gap-1 p-1 bg-slate-950/90 border border-slate-700 rounded-lg shrink-0"
              role="group"
              aria-label={t('Dil seçimi', 'Language selector')}
            >
              <button
                type="button"
                onClick={() => setLang('tr')}
                aria-pressed={lang === 'tr'}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  lang === 'tr'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Türkçe
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  lang === 'en'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div className="bg-slate-800/70 p-4 sm:p-5 rounded-xl border border-slate-700 mb-4 hover:border-slate-500 transition-colors shadow-inner">
            <label className="flex items-center justify-between cursor-pointer group">
              <div className="flex flex-col gap-1">
                <span className="font-bold text-base sm:text-lg text-white">
                  {t('YZ Şehir Danışmanı', 'AI City Advisor')}
                </span>
                <span className="text-sm text-slate-200 leading-relaxed">
                  {t(
                    'Gemini API üzerinden dinamik görevleri ve şehir haberlerini etkinleştir',
                    'Enable dynamic city missions and news via Gemini API'
                  )}
                </span>
              </div>

              <div className="relative flex-shrink-0 ml-4">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={aiEnabled}
                  onChange={(e) => setAiEnabled(e.target.checked)}
                />
                <div className="w-11 h-6 bg-slate-700 rounded-full peer peer-focus:ring-2 peer-focus:ring-cyan-500/40 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-300 after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600 peer-checked:after:bg-white"></div>
              </div>
            </label>
          </div>

          {/* Local Mode Only Metadata */}
          <div className="mb-4 flex items-center gap-2 text-xs text-slate-300 px-1">
            <HardDrive className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>{t('Yerel Mod', 'Local Mode')}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-400">
              {t(
                'Kayıtlar yalnızca bu cihazda saklanır',
                'Saves are stored locally on this device'
              )}
            </span>
          </div>

          {hasSave && onResume && (
            <button
              onClick={onResume}
              className="w-full py-4 mb-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold rounded-xl shadow-lg shadow-emerald-950/40 transform transition-all hover:scale-[1.02] active:scale-[0.98] text-lg tracking-wide flex items-center justify-center gap-2.5 border border-emerald-400/30 cursor-pointer"
            >
              <span>💾</span> {t('Kayıtlı Şehre Devam Et', 'Resume Saved City')}
            </button>
          )}

          <button
            onClick={() => onStart(aiEnabled)}
            className={`w-full py-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-xl shadow-lg shadow-cyan-900/20 transform transition-all hover:scale-[1.02] active:scale-[0.98] text-lg tracking-wide cursor-pointer ${hasSave ? 'opacity-90 text-base border border-slate-700 hover:opacity-100' : ''}`}
          >
            {hasSave
              ? t('Yeni Şehir Kur', 'Start New City')
              : t('İnşaya Başla', 'Start Building')}
          </button>

          {onOpenMultiplayer && (
            <button
              type="button"
              disabled={multiplayerDisabled}
              aria-disabled={multiplayerDisabled}
              onClick={() => {
                if (!multiplayerDisabled) onOpenMultiplayer();
              }}
              className={`w-full py-3.5 mt-3 font-bold rounded-xl border text-base tracking-wide flex items-center justify-center gap-2 transition-all ${
                multiplayerDisabled
                  ? 'bg-slate-800/80 text-slate-400 border-slate-700 opacity-60 cursor-not-allowed'
                  : 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-950/40 border-indigo-400/40 transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer'
              }`}
            >
              {multiplayerDisabled ? (
                <Lock className="w-4 h-4 shrink-0 text-slate-400" />
              ) : (
                <Users className="w-5 h-5 shrink-0" />
              )}
              <span>
                {t(
                  'Çevrimiçi Çok Oyunculu (Dünya & Co-op)',
                  'Online Multiplayer (World & Co-op)'
                )}
              </span>
            </button>
          )}

          <div className="mt-3">
            <PWAInstallButton />
          </div>

          <div className="mt-6 text-center">
            <a
              href="https://x.com/ammaar"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-cyan-400 transition-colors font-mono group"
            >
              <span>{t('Geliştiren:', 'Built by:')}</span>
              <span className="font-bold group-hover:underline decoration-cyan-500/50 underline-offset-2">@ammaar</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StartScreen;