import React, { useState, useEffect } from 'react';
import { economyService } from '../services/economy';
import { billingService, PRODUCT_CATALOG } from '../services/billing';
import { adService } from '../services/ads';
import { analyticsService } from '../services/analytics';
import { Coins, Sparkles, Flame, Play, Clock, ShieldCheck, X } from 'lucide-react';
import { Language, useLanguage } from '../services/i18n';

interface GameStoreProps {
  onClose: () => void;
  onStateChangeTrigger: () => void;
}

const PRODUCT_COPY: Record<string, { tr: { name: string; description: string }; en: { name: string; description: string } }> = {
  coins_pack_small: {
    tr: { name: 'Küçük Altın Paketi', description: 'İnşaatlar için hızlı bir nakit desteği alın' },
    en: { name: 'Small Coin Pack', description: 'Quick cash boost for city construction' },
  },
  coins_pack_medium: {
    tr: { name: 'Orta Altın Paketi', description: 'Sağlam bir hazine temeli oluşturun' },
    en: { name: 'Medium Coin Pack', description: 'Build a strong treasury foundation' },
  },
  coins_pack_large: {
    tr: { name: 'Büyük Altın Paketi', description: 'İmparatorluğunuz için devasa bir altın kasası' },
    en: { name: 'Large Coin Pack', description: 'Massive vault of coins for your empire' },
  },
  gems_pack_small: {
    tr: { name: 'Küçük Mücevher Paketi', description: 'Parlak premium mücevherlerden oluşan küçük bir kese' },
    en: { name: 'Small Gem Pack', description: 'A small pouch of gleaming premium gems' },
  },
  gems_pack_large: {
    tr: { name: 'Büyük Mücevher Paketi', description: 'Mücevherlerle dolu parlayan bir sandık' },
    en: { name: 'Large Gem Pack', description: 'A glittering chest packed with gems' },
  },
  starter_bundle: {
    tr: { name: 'Başlangıç Paketi', description: 'Yeni belediye başkanları için harika değer paketi' },
    en: { name: 'Starter Bundle', description: 'Great value starter pack for new mayors' },
  },
  builder_bundle: {
    tr: { name: 'İnşaatçı Paketi', description: 'Ekstra malzemelerle inşaatları hızlandırın' },
    en: { name: 'Builder Bundle', description: 'Speed up builds with bonus materials' },
  },
  mayor_bundle: {
    tr: { name: 'Başkan Paketi', description: 'Şehrinizi hızla büyütmek için üst düzey güç paketi' },
    en: { name: 'Mayor Bundle', description: 'Premier power pack to scale your city fast' },
  },
  premium_decoration_pack: {
    tr: { name: 'Premium Dekorasyon Paketi', description: 'Altın heykeller ve özel park süslemelerini açın' },
    en: { name: 'Premium Decoration Pack', description: 'Unlock golden statues and custom park decor' },
  },
  legendary_building_pack: {
    tr: { name: 'Efsanevi Bina Paketi', description: 'Fütüristik Füzyon Enerji Merkezinin kilidini açar' },
    en: { name: 'Legendary Building Pack', description: 'Unlocks the futuristic Fusion Power Hub' },
  },
  vip_membership: {
    tr: { name: 'VIP Üyelik (Aylık)', description: 'Sürekli güçlendirmeler, 2x günlük ödüller ve VIP rozeti kazanın' },
    en: { name: 'VIP Membership (Monthly)', description: 'Earn steady boosts, 2x daily rewards, and VIP badge' },
  },
  season_pass: {
    tr: { name: 'AUTHERION Sezon Bileti', description: 'Etkinliklerde ikincil kademe ödüllerini ve güçlendirmeleri açar' },
    en: { name: 'AUTHERION Season Pass', description: 'Unlock second-tier event rewards and boosts' },
  },
};

export const GameStore: React.FC<GameStoreProps> = ({
  onClose,
  onStateChangeTrigger,
}) => {
  const { lang, t } = useLanguage();
  const [ecoState, setEcoState] = useState(economyService.getState());
  const [adRewardStatus, setAdRewardStatus] = useState(economyService.getDailyRewardStatus());
  const [doubleIncomeSec, setDoubleIncomeSec] = useState(economyService.getDoubleIncomeRemainingSec());
  const [watchingAd, setWatchingAd] = useState(false);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [storeNotice, setStoreNotice] = useState<{ text: string; tone: 'success' | 'warn' } | null>(null);

  const showNotice = (text: string, tone: 'success' | 'warn' = 'success') => {
    setStoreNotice({ text, tone });
  };

  useEffect(() => {
    if (!storeNotice) return;
    const timerId = setTimeout(() => setStoreNotice(null), 4500);
    return () => clearTimeout(timerId);
  }, [storeNotice]);

  useEffect(() => {
    analyticsService.trackEvent('shop_opened');

    const timer = setInterval(() => {
      setDoubleIncomeSec(economyService.getDoubleIncomeRemainingSec());
      setAdRewardStatus(economyService.getDailyRewardStatus());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleClaimDaily = () => {
    const rewards = economyService.claimDailyReward();
    if (rewards) {
      showNotice(
        t(
          `Günlük Ödül Alındı: +${rewards.coins} Altın, +${rewards.gems} Mücevher (${rewards.streak} günlük seri)`,
          `Daily Reward Claimed: +${rewards.coins} Coins, +${rewards.gems} Gems (${rewards.streak}-day streak)`
        ),
        'success'
      );
      setEcoState(economyService.getState());
      onStateChangeTrigger();
    }
  };

  const handleWatchAd = async (rewardType: 'COINS_500' | 'DOUBLE_INCOME') => {
    setWatchingAd(true);
    const success = await adService.watchRewardedAd(rewardType);
    setWatchingAd(false);
    
    if (success) {
      if (rewardType === 'COINS_500') {
        economyService.addCoins(500, 'ad_reward');
        showNotice(
          t('Reklam Ödülü Alındı: Hazinenize +500 Altın eklendi!', 'Ad Reward Claimed: +500 Coins added to treasury!'),
          'success'
        );
      } else if (rewardType === 'DOUBLE_INCOME') {
        economyService.activateDoubleIncome(10); // 10 mins
        showNotice(
          t('2x Gelir Etkinleşti: Vergi gelirleri 10 dakika boyunca iki katına çıktı!', '2x Income Activated: Tax revenue doubled for 10 minutes!'),
          'success'
        );
      }
      setEcoState(economyService.getState());
      onStateChangeTrigger();
    } else {
      showNotice(
        t('Reklam kapatıldı veya kullanılamıyor. Ödül kazanılmadı.', 'Ad dismissed or unavailable. No reward earned.'),
        'warn'
      );
    }
  };

  const handleBuyProduct = async (productId: string) => {
    setPurchasingId(productId);
    const success = await billingService.buyProduct(productId);
    setPurchasingId(null);
    
    if (success) {
      showNotice(
        t('Satın Alma Başarılı! AUTHERION’a desteğiniz için teşekkürler!', 'Purchase Complete! Thank you for supporting AUTHERION!'),
        'success'
      );
      setEcoState(economyService.getState());
      onStateChangeTrigger();
    } else {
      showNotice(
        t('İşlem iptal edildi veya başarısız oldu.', 'Transaction cancelled or failed.'),
        'warn'
      );
    }
  };

  const getProductText = (prod: (typeof PRODUCT_CATALOG)[number], language: Language) => {
    return PRODUCT_COPY[prod.id]?.[language] ?? { name: prod.name, description: prod.description };
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md pointer-events-auto overflow-hidden">
      <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col max-h-[92dvh]">
        
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/50 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-yellow-500/15 border border-yellow-500/30 rounded-xl text-yellow-500 shrink-0">
              <Coins className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-slate-100 leading-tight truncate">
                {t('AUTHERION Mağaza ve Ödüller', 'AUTHERION Store & Rewards')}
              </h1>
              <p className="text-[10px] text-slate-400 font-mono truncate">
                {t('Günlük hediyeler alın, reklam izleyin ve paketleri açın', 'Claim daily gifts, watch ads, and unlock packs')}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            aria-label={t('Mağazayı kapat', 'Close store')}
            className="w-10 h-10 rounded-full border border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Player current funds info panel */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-3.5 bg-slate-950 border-b border-slate-850 flex flex-wrap justify-between items-center gap-2 text-xs text-slate-300 font-mono shrink-0">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-gray-400">{t('Bakiye:', 'Balance:')}</span>
              <span className="text-green-400 font-black">${ecoState.coins.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-gray-400">{t('Mücevher:', 'Gems:')}</span>
              <span className="text-purple-300 font-black">💎 {ecoState.gems}</span>
            </div>
            {billingService.isVIP() && (
              <span className="px-2 py-0.5 bg-yellow-500/15 border border-yellow-500/40 text-yellow-500 text-[9px] font-black uppercase rounded tracking-widest flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> {t('VIP AKTİF', 'VIP ACTIVE')}
              </span>
            )}
          </div>
          {doubleIncomeSec > 0 && (
            <div className="flex items-center gap-1.5 text-orange-400 font-bold text-[10px]">
              <Clock className="w-3.5 h-3.5 animate-spin-slow" /> {t('2X GELİR:', '2X INCOME:')} {Math.floor(doubleIncomeSec / 60)}:{(doubleIncomeSec % 60).toString().padStart(2, '0')}
            </div>
          )}
        </div>

        {/* Inline Toast Banner */}
        {storeNotice && (
          <div
            className={`px-4 py-2.5 sm:px-6 text-xs font-medium border-b flex items-center justify-between gap-2 shrink-0 ${
              storeNotice.tone === 'success'
                ? 'bg-emerald-950/60 border-emerald-700/50 text-emerald-200'
                : 'bg-amber-950/60 border-amber-700/50 text-amber-200'
            }`}
          >
            <span>{storeNotice.text}</span>
            <button
              onClick={() => setStoreNotice(null)}
              className="text-slate-400 hover:text-white text-xs px-1.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Content body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6 no-scrollbar">
          
          {/* Daily login reward and Rewarded ads row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Daily Gift */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4.5 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start">
                  <span className="text-xs font-black text-slate-100 uppercase tracking-widest flex items-center gap-1.5">
                    🎁 {t('Günlük Hediye', 'Daily Gift')}
                  </span>
                  <div className="flex items-center gap-1 text-[10px] text-orange-400 font-bold bg-orange-950/20 border border-orange-900/30 px-1.5 py-0.5 rounded">
                    <Flame className="w-3 h-3" /> {t(`Seri: ${ecoState.dailyStreak} Gün`, `Streak: ${ecoState.dailyStreak}d`)}
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {t(
                    'Belediye inşaat programlarını finanse etmek için her gün ücretsiz altın ve özel mücevher alın.',
                    'Claim free coins and special gems every day to fund civic construction programs.'
                  )}
                </p>
              </div>

              <div className="mt-4 bg-slate-950/80 border border-slate-850 p-2.5 rounded-lg flex justify-between items-center">
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-500 uppercase tracking-widest">
                    {t('Sonraki Ödül', 'Next Reward')}
                  </span>
                  <span className="text-sm font-bold text-slate-200 mt-0.5 flex items-center gap-2">
                    <span>💰 +{1000 * (1 + ecoState.dailyStreak * 0.2)}</span>
                    <span className="text-purple-300">💎 +{10 * (1 + ecoState.dailyStreak * 0.2)}</span>
                  </span>
                </div>
                {adRewardStatus.claimable ? (
                  <button 
                    onClick={handleClaimDaily}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider rounded-lg shadow-lg cursor-pointer transition-colors"
                  >
                    {t('Hediye Al', 'Claim')}
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-slate-500">
                    {t('Kalan:', 'Next:')} {Math.floor(adRewardStatus.timeRemainingMs / (3600000))}:
                    {Math.floor((adRewardStatus.timeRemainingMs % 3600000) / 60000).toString().padStart(2, '0')}:
                    {Math.floor((adRewardStatus.timeRemainingMs % 60000) / 1000).toString().padStart(2, '0')}
                  </span>
                )}
              </div>
            </div>

            {/* Rewarded Ads card */}
            <div className="bg-slate-950/40 border border-slate-800 rounded-xl p-4.5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-100 uppercase tracking-widest flex items-center gap-1.5">
                    📺 {t('Ödüllü Bonuslar', 'Rewarded Bonuses')}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {t(
                    'Şehir hazinenize katkı sağlamak için isteğe bağlı kısa ödül videoları izleyin.',
                    'Watch optional short reward clips to boost your city treasury.'
                  )}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4">
                <button
                  disabled={watchingAd || !adService.isAdAvailable()}
                  onClick={() => handleWatchAd('COINS_500')}
                  className="flex flex-col items-center justify-center p-2.5 bg-slate-950/80 hover:bg-slate-900 border border-slate-850 rounded-lg hover:border-indigo-500/50 transition-colors cursor-pointer group"
                >
                  <Play className="w-4 h-4 text-indigo-400 group-hover:scale-110 transition-transform mb-1" />
                  <span className="text-[10px] font-bold text-slate-200 leading-none">
                    {t('500 Altın Al', 'Get 500 Coins')}
                  </span>
                  <span className="text-[8px] text-slate-500 mt-1">
                    {t('Anında eklenir', 'Instant grant')}
                  </span>
                </button>
                <button
                  disabled={watchingAd || !adService.isAdAvailable() || doubleIncomeSec > 0}
                  onClick={() => handleWatchAd('DOUBLE_INCOME')}
                  className="flex flex-col items-center justify-center p-2.5 bg-slate-950/80 hover:bg-slate-900 border border-slate-850 rounded-lg hover:border-orange-500/50 transition-colors cursor-pointer group"
                >
                  <Play className="w-4 h-4 text-orange-400 group-hover:scale-110 transition-transform mb-1" />
                  <span className="text-[10px] font-bold text-slate-200 leading-none">
                    {t('2x Vergi (10 dk)', '2x Taxes (10m)')}
                  </span>
                  <span className="text-[8px] text-slate-500 mt-1">
                    {t('Aktif çarpan', 'Active multiplier')}
                  </span>
                </button>
              </div>
            </div>

          </div>

          {/* IAP Store Packs Catalog */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-400" /> {t('Özel Paketler ve Altın Paketleri', 'Special Bundles & Coin Packs')}
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {PRODUCT_CATALOG.map(prod => {
                const copy = getProductText(prod, lang);
                return (
                  <div key={prod.id} className="bg-slate-950/20 hover:bg-slate-950/40 border border-slate-850 hover:border-slate-800 p-3.5 rounded-xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 transition-all">
                    <div className="space-y-1 max-w-full sm:max-w-[70%]">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-slate-200">{copy.name}</h4>
                        {prod.id.includes('bundle') && (
                          <span className="px-1.5 py-0.5 bg-red-500/10 border border-red-500/20 text-red-400 text-[8px] font-bold uppercase rounded">
                            {t('PROMOSYON', 'DEAL')}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-tight">{copy.description}</p>
                      <div className="text-[9px] font-mono text-indigo-300">
                        {t('Ödüller:', 'Rewards:')}{' '}
                        {prod.rewards.coins ? `💰${prod.rewards.coins.toLocaleString()} ${t('Altın', 'Coins')} ` : ''}
                        {prod.rewards.gems ? `💎${prod.rewards.gems} ${t('Mücevher', 'Gems')} ` : ''}
                        {prod.rewards.materials ? `🏗️${prod.rewards.materials} ${t('Malzeme', 'Materials')} ` : ''}
                        {prod.rewards.vip ? `👑 ${t('VIP durumu', 'VIP Status')}` : ''}
                        {prod.rewards.pass ? `🎫 ${t('Sezon Bileti', 'Season Pass')}` : ''}
                      </div>
                    </div>
                    <button
                      disabled={purchasingId !== null}
                      onClick={() => handleBuyProduct(prod.id)}
                      className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-850 text-white text-xs font-black rounded-lg shadow-md cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {purchasingId === prod.id ? t('Yükleniyor...', 'Loading...') : `$${prod.priceUSD}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
export default GameStore;
