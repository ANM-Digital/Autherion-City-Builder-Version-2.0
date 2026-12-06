import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { AdPresentationRequest } from '../services/ads';
import { useLanguage } from '../services/i18n';

interface AdMobOverlayModalProps {
  request: AdPresentationRequest;
  onComplete: (completed: boolean) => void;
}

export const AdMobOverlayModal: React.FC<AdMobOverlayModalProps> = ({
  request,
  onComplete,
}) => {
  const { t } = useLanguage();
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    setSecondsLeft(5);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [request]);

  const rewardLabel =
    request.rewardType === 'DOUBLE_INCOME'
      ? t('2x Vergi Geliri (10 dk)', '2x Tax Income (10m)')
      : t('+500 Hazine Altını', '+500 Treasury Coins');

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 bg-slate-950/95 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold text-slate-100">
              {t('Sponsorlu Ödül', 'Sponsored Reward')}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onComplete(secondsLeft === 0)}
            className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            {secondsLeft > 0 ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>{t(`Atla (${secondsLeft} sn)`, `Skip (${secondsLeft}s)`)}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('Al', 'Claim')}</span>
              </>
            )}
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center gap-4">
          <div className="w-full rounded-xl bg-gradient-to-br from-sky-900/70 via-indigo-950 to-slate-950 border border-sky-500/30 p-6 space-y-2">
            <Award className="w-10 h-10 text-amber-400 mx-auto" />
            <div className="text-sm font-bold text-white">
              {t('Ödüllü Şehir Desteği', 'Rewarded Civic Boost')}
            </div>
            <p className="text-xs text-slate-300">
              {t('Ödül:', 'Reward:')}{' '}
              <span className="text-emerald-300 font-bold">{rewardLabel}</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {t(
                'Süre dolduğunda ödülünüzü şehrinizin hazinesine ekleyebilirsiniz.',
                'Once the timer completes, claim your bonus directly into your city treasury.'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={() => onComplete(true)}
            className={`w-full min-h-[44px] rounded-xl font-bold text-sm transition-colors ${
              secondsLeft > 0
                ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-lg'
            }`}
          >
            {secondsLeft > 0
              ? t(`Ödül ${secondsLeft} sn içinde açılacak...`, `Reward unlocks in ${secondsLeft}s...`)
              : t(`Ödülü Ver (${rewardLabel})`, `Grant Reward (${rewardLabel})`)}
          </button>
        </div>
      </div>
    </div>
  );
};
