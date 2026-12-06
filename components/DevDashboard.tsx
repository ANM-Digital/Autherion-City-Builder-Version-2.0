import React, { useState, useEffect } from 'react';
import { analyticsService, AnalyticsEvent, CrashEvent } from '../services/analytics';
import { adService, AdRewardType } from '../services/ads';
import { economyService } from '../services/economy';
import { billingService, PRODUCT_CATALOG } from '../services/billing';
import { firebaseService } from '../services/firebase';
import { cloudService } from '../services/cloud';
import { notificationService, NotificationPayload } from '../services/notifications';
import { configService, RemoteConfigValues } from '../services/config';
import { Terminal, Shield, Award, Sparkles, AlertOctagon, RefreshCw, Send, Trash2, X, Sliders, Activity, Landmark, Bell } from 'lucide-react';

interface DevDashboardProps {
  onClose: () => void;
  // Trigger general re-renders in the parent app
  onStateChangeTrigger: () => void;
}

export const DevDashboard: React.FC<DevDashboardProps> = ({ onClose, onStateChangeTrigger }) => {
  const [activeTab, setActiveTab] = useState<'analytics' | 'player' | 'monetization' | 'firebase' | 'config' | 'toggles'>('analytics');
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [crashes, setCrashes] = useState<CrashEvent[]>([]);
  const [notifLogs, setNotifLogs] = useState<NotificationPayload[]>([]);
  const [ecoState, setEcoState] = useState(economyService.getState());
  const [rcValues, setRcValues] = useState<RemoteConfigValues>(configService.getAll());
  
  // Custom award states
  const [awardCoins, setAwardCoins] = useState(1000);
  const [awardGems, setAwardGems] = useState(100);
  const [testLogMsg, setTestLogMsg] = useState('Simülasyon uyarısı: sınır dışı kontrolü');

  // Multi-toggle states from Services
  const [servGA, setServGA] = useState(analyticsService.getGAEnabled());
  const [servCrashlytics, setServCrashlytics] = useState(analyticsService.getCrashlyticsEnabled());
  const [servAds, setServAds] = useState(adService.getAdsEnabled());
  const [servNotif, setServNotif] = useState(notificationService.getNotificationsEnabled());
  const [servFirebase, setServFirebase] = useState(firebaseService.getFirebaseEnabled());
  const [fbCheckMsg, setFbCheckMsg] = useState<string | null>(null);

  useEffect(() => {
    // Poll logs occasionally while open
    const interval = setInterval(() => {
      setEvents([...analyticsService.getEventHistory()]);
      setCrashes([...analyticsService.getCrashHistory()]);
      setNotifLogs([...notificationService.getReceivedLogs()]);
      setEcoState(economyService.getState());
    }, 1000);

    setEvents([...analyticsService.getEventHistory()]);
    setCrashes([...analyticsService.getCrashHistory()]);
    setNotifLogs([...notificationService.getReceivedLogs()]);

    return () => clearInterval(interval);
  }, []);

  const handleServiceToggle = (service: string, val: boolean) => {
    switch (service) {
      case 'ga':
        analyticsService.setGAEnabled(val);
        setServGA(val);
        break;
      case 'crashlytics':
        analyticsService.setCrashlyticsEnabled(val);
        setServCrashlytics(val);
        break;
      case 'ads':
        adService.setAdsEnabled(val);
        setServAds(val);
        break;
      case 'notif':
        notificationService.setNotificationsEnabled(val);
        setServNotif(val);
        break;
      case 'firebase':
        firebaseService.setFirebaseEnabled(val);
        setServFirebase(val);
        break;
    }
    analyticsService.trackEvent('dev_setting_changed', { service, value: val });
  };

  const handleTriggerCrash = (type: CrashEvent['type']) => {
    analyticsService.logCrash(type, testLogMsg, "at DevDashboard.handleTriggerCrash (DevDashboard.tsx:69:21)");
    setCrashes([...analyticsService.getCrashHistory()]);
  };

  const handleAwardCoins = () => {
    economyService.addCoins(awardCoins, 'dev_console');
    setEcoState(economyService.getState());
    onStateChangeTrigger();
  };

  const handleAwardGems = () => {
    economyService.addGems(awardGems, 'dev_console');
    setEcoState(economyService.getState());
    onStateChangeTrigger();
  };

  const handleAdProviderChange = (prov: 'mock' | 'admob' | 'unity' | 'applovin') => {
    adService.setProvider(prov);
  };

  const handleBillingProviderChange = (prov: 'stripe' | 'googleplay' | 'storekit') => {
    billingService.setProvider(prov);
  };

  const handlePushNotif = (notifType: string) => {
    switch (notifType) {
      case 'daily':
        notificationService.pushDailyRewardReady();
        break;
      case 'build':
        notificationService.pushConstructionComplete("Sanayi Tesisi");
        break;
      case 'season':
        notificationService.pushSeasonEventAlert(rcValues.seasonEvent.name);
        break;
      case 'promo':
        notificationService.pushSpecialPromotion("Başlangıç Paketi", rcValues.specialPromotions.discountPct);
        break;
      case 'inactive':
        notificationService.pushInactiveReminder();
        break;
    }
  };

  const handleUpdateRcValue = (field: string, subField: string, val: any) => {
    const updated = { ...rcValues };
    if (subField) {
      (updated as any)[field] = {
        ...(updated as any)[field],
        [subField]: val
      };
    } else {
      (updated as any)[field] = val;
    }
    setRcValues(updated);
    configService.updateConfigValue(field as any, (updated as any)[field]);
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md pointer-events-auto overflow-hidden">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[92dvh] md:max-h-[85dvh]">
        
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/80 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 bg-indigo-600/20 border border-indigo-500/30 rounded-lg text-indigo-400 shrink-0">
              <Terminal className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-slate-100 tracking-tight truncate">
                AUTHERION Geliştirici Paketi
              </h1>
              <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest mt-0.5 truncate">Tanılama ve sistem simülatörü</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 rounded-full border border-slate-700/80 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sidebar/Tab layout */}
        <div className="flex flex-1 min-h-0 overflow-hidden flex-col md:flex-row">
          {/* Tabs Sidebar */}
          <div className="w-full md:w-56 shrink-0 bg-slate-950/40 border-b md:border-b-0 md:border-r border-slate-800/80 p-2 sm:p-3 flex flex-row md:flex-col gap-1 overflow-x-auto md:overflow-x-visible no-scrollbar">
            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'analytics' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Activity className="w-4 h-4" />
              Analiz ve Çökmeler
            </button>
            <button
              onClick={() => setActiveTab('player')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'player' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Award className="w-4 h-4" />
              Oyuncu Ekonomisi
            </button>
            <button
              onClick={() => setActiveTab('monetization')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'monetization' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Landmark className="w-4 h-4" />
              Reklam ve Ödeme (IAP)
            </button>
            <button
              onClick={() => setActiveTab('firebase')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'firebase' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Shield className="w-4 h-4" />
              Firebase Bulut Kayıt
            </button>
            <button
              onClick={() => setActiveTab('config')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'config' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Sliders className="w-4 h-4" />
              Ayarlar ve Bildirim
            </button>
            <button
              onClick={() => setActiveTab('toggles')}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap md:w-full ${
                activeTab === 'toggles' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Sliders className="w-4 h-4" />
              Özellik Anahtarları
            </button>
          </div>

          {/* Active Tab Panel */}
          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto no-scrollbar bg-slate-900/40">
            
            {/* ANALYTICS & CRASHES */}
            {activeTab === 'analytics' && (
              <div className="flex flex-col gap-6">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Analiz Olay Akışı (GA4 Akışı)</h3>
                    <p className="text-[10px] text-slate-400 font-mono">AnalyticsService üzerinden iletilen gerçek zamanlı eylemler</p>
                  </div>
                  <button 
                    onClick={() => { analyticsService.clearHistory(); setEvents([]); }}
                    className="px-2.5 py-1 text-[10px] uppercase font-bold text-red-400 border border-red-900/30 bg-red-950/20 hover:bg-red-950/40 rounded-lg cursor-pointer"
                  >
                    Akışı Temizle
                  </button>
                </div>

                <div className="h-44 overflow-y-auto border border-slate-800 bg-slate-950/90 rounded-xl p-3 font-mono text-[10px] flex flex-col gap-1.5 no-scrollbar">
                  {events.length === 0 ? (
                    <div className="text-slate-600 text-center py-8 italic">Henüz olay yakalanmadı. Akışı görmek için oyunda eylemler tetikleyin.</div>
                  ) : (
                    events.map((e, index) => (
                      <div key={e.id || index} className="flex gap-2 text-slate-300 border-b border-slate-900 pb-1">
                        <span className="text-indigo-400">[{new Date(e.timestamp).toLocaleTimeString()}]</span>
                        <span className="text-emerald-400 font-bold">{e.name}</span>
                        {e.params && (
                          <span className="text-slate-500 truncate max-w-lg">
                            {JSON.stringify(e.params)}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Crashlytics İstisna Panosu</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Yakalanan sistem çökme dökümlerini simüle edin ve inceleyin</p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <button onClick={() => handleTriggerCrash('fatal')} className="px-3 py-1.5 bg-red-950/30 hover:bg-red-950/50 border border-red-900/30 rounded-lg text-red-400 text-[10px] font-bold cursor-pointer">
                    💥 Kritik Çökme
                  </button>
                  <button onClick={() => handleTriggerCrash('non-fatal')} className="px-3 py-1.5 bg-orange-950/30 hover:bg-orange-950/50 border border-orange-900/30 rounded-lg text-orange-400 text-[10px] font-bold cursor-pointer">
                    ⚠️ Kritik Olmayan Hata
                  </button>
                  <button onClick={() => handleTriggerCrash('network')} className="px-3 py-1.5 bg-sky-950/30 hover:bg-sky-950/50 border border-sky-900/30 rounded-lg text-sky-400 text-[10px] font-bold cursor-pointer">
                    🌐 Ağ Hatası
                  </button>
                  <button onClick={() => handleTriggerCrash('rendering')} className="px-3 py-1.5 bg-emerald-950/30 hover:bg-emerald-950/50 border border-emerald-900/30 rounded-lg text-emerald-400 text-[10px] font-bold cursor-pointer">
                    🎨 Çizim Hatası
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testLogMsg}
                    onChange={e => setTestLogMsg(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 font-mono outline-none"
                    placeholder="Özel istisna metin mesajı..."
                  />
                </div>

                <div className="h-28 overflow-y-auto border border-slate-800 bg-slate-950/90 rounded-xl p-3 font-mono text-[10px] flex flex-col gap-1.5 no-scrollbar">
                  {crashes.length === 0 ? (
                    <div className="text-slate-600 text-center py-4 italic">Temiz sayfa. Kaydedilmiş Crashlytics istisnası yok.</div>
                  ) : (
                    crashes.map((c, index) => (
                      <div key={c.id || index} className="flex flex-col text-red-300 border-b border-slate-900 pb-1">
                        <div className="flex gap-2">
                          <span className="text-red-500 font-black">[{c.type.toUpperCase()}]</span>
                          <span>{c.message}</span>
                        </div>
                        {c.stack && <span className="text-[8px] text-slate-500">{c.stack}</span>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* PLAYER ECONOMY */}
            {activeTab === 'player' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Oyuncu Cüzdanı ve İlerleme</h3>
                  <p className="text-[10px] text-slate-400 font-mono">EconomyService değerlerini gerçek zamanlı denetleyin ve değiştirin</p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-slate-950/40 border border-slate-800 p-3.5 rounded-xl flex flex-col">
                    <span className="text-[8px] uppercase font-bold tracking-widest text-slate-400">Altın Bakiyesi</span>
                    <span className="text-base font-mono font-black text-green-400 mt-1">
                      ${ecoState.coins.toLocaleString()}
                    </span>
                  </div>

                  <div className="bg-slate-950/40 border border-slate-800 p-3.5 rounded-xl flex flex-col">
                    <span className="text-[8px] uppercase font-bold tracking-widest text-slate-400">Mücevher Bakiyesi</span>
                    <span className="text-base font-mono font-black text-purple-300 mt-1">
                      💎 {ecoState.gems}
                    </span>
                  </div>

                  <div className="bg-slate-950/40 border border-slate-800 p-3.5 rounded-xl flex flex-col">
                    <span className="text-[8px] uppercase font-bold tracking-widest text-slate-400">Başkan Seviyesi (XP)</span>
                    <span className="text-base font-mono font-black text-blue-400 mt-1">
                      Svy {ecoState.level} ({ecoState.xp} XP)
                    </span>
                  </div>

                  <div className="bg-slate-950/40 border border-slate-800 p-3.5 rounded-xl flex flex-col">
                    <span className="text-[8px] uppercase font-bold tracking-widest text-slate-400">Günlük Seri</span>
                    <span className="text-base font-mono font-black text-amber-400 mt-1">
                      🔥 {ecoState.dailyStreak} gün
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Coins granter */}
                  <div className="bg-slate-950/30 border border-slate-800/80 p-4 rounded-xl flex flex-col gap-3">
                    <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Nakit Ver (Altın)</span>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={awardCoins}
                        onChange={e => setAwardCoins(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-28 bg-slate-950 border border-slate-850 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-mono outline-none"
                      />
                      <button 
                        onClick={handleAwardCoins}
                        className="flex-1 bg-green-600 hover:bg-green-500 text-white text-xs font-bold rounded-lg px-3 py-1 cursor-pointer transition-colors"
                      >
                        Altın Ver
                      </button>
                    </div>
                  </div>

                  {/* Gems granter */}
                  <div className="bg-slate-950/30 border border-slate-800/80 p-4 rounded-xl flex flex-col gap-3">
                    <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Mücevher Ver</span>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={awardGems}
                        onChange={e => setAwardGems(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-28 bg-slate-950 border border-slate-850 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-mono outline-none"
                      />
                      <button 
                        onClick={handleAwardGems}
                        className="flex-1 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg px-3 py-1 cursor-pointer transition-colors"
                      >
                        Mücevher Ver
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex gap-2">
                  <button 
                    onClick={() => {
                      economyService.setState({ xp: ecoState.xp + 500 });
                      setEcoState(economyService.getState());
                      onStateChangeTrigger();
                    }}
                    className="flex-1 bg-blue-600/30 border border-blue-900/30 hover:bg-blue-600/40 text-blue-300 py-2.5 px-2 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    +500 XP Ver
                  </button>
                  <button 
                    onClick={() => {
                      economyService.claimDailyReward();
                      setEcoState(economyService.getState());
                      onStateChangeTrigger();
                    }}
                    className="flex-1 bg-amber-600/30 border border-amber-900/30 hover:bg-amber-600/40 text-amber-300 py-2.5 px-2 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Günlük Ödülü Zorla Al
                  </button>
                  <button 
                    onClick={() => {
                      analyticsService.trackEvent('building_upgraded', { building_type: 'Residential', level: 2 });
                      setEvents([...analyticsService.getEventHistory()]);
                    }}
                    className="flex-1 bg-violet-600/30 border border-violet-900/30 hover:bg-violet-600/40 text-violet-300 py-2.5 px-2 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Bina Yükseltme Simüle Et
                  </button>
                  <button 
                    onClick={() => {
                      economyService.resetAllProgress();
                      setEcoState(economyService.getState());
                      onStateChangeTrigger();
                    }}
                    className="flex-1 bg-red-600/30 border border-red-900/30 hover:bg-red-600/40 text-red-300 py-2.5 px-2 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Ekonomi Durumunu Sıfırla
                  </button>
                </div>
              </div>
            )}

            {/* ADVERTISING & BILLING */}
            {activeTab === 'monetization' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Reklam Aracılık Çekirdeği</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Çalışma zamanında reklam SDK sağlayıcılarını Bağımlılık Enjeksiyonu ile değiştirin</p>
                </div>

                <div className="bg-slate-950/30 border border-slate-800 p-4 rounded-xl flex flex-col gap-3">
                  <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Aktif Aracılık Motoru</span>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      { key: 'mock', name: 'Mock Ads SDK' },
                      { key: 'admob', name: 'Google AdMob' },
                      { key: 'unity', name: 'Unity Ads' },
                      { key: 'applovin', name: 'AppLovin MAX' }
                    ].map(prov => (
                      <button
                        key={prov.key}
                        onClick={() => handleAdProviderChange(prov.key as any)}
                        className={`px-3 py-2 text-[10px] font-bold border rounded-lg cursor-pointer ${
                          adService.getActiveProviderName() === prov.name 
                            ? 'bg-emerald-600 border-emerald-500 text-white shadow-md' 
                            : 'border-slate-800 bg-slate-950 hover:bg-slate-900 text-slate-400'
                        }`}
                      >
                        {prov.name}
                      </button>
                    ))}
                  </div>

                  <div className="text-[10px] font-bold text-slate-400 mt-2 flex justify-between">
                    <span>Ödüllü Reklam durumu: {adService.isAdAvailable() ? '🟢 HAZIR' : '🔴 ENGELLİ'}</span>
                    <span>Bu Oturumda İzlenen Reklam: {adService.getStats().watchedCount}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Ödeme Motorları (Satın Alma Kataloğu)</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Stripe Web ödemesi ile yerel App Store / Play Store API bağdaştırıcılarını doğrulayın</p>
                </div>

                <div className="bg-slate-950/30 border border-slate-800 p-4 rounded-xl flex flex-col gap-3">
                  <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Aktif Mağaza Bağdaştırıcısı</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'stripe', name: 'Stripe Web Payments' },
                      { key: 'googleplay', name: 'Google Play Billing' },
                      { key: 'storekit', name: 'Apple StoreKit' }
                    ].map(prov => (
                      <button
                        key={prov.key}
                        onClick={() => handleBillingProviderChange(prov.key as any)}
                        className={`px-3 py-2 text-[10px] font-bold border rounded-lg cursor-pointer ${
                          billingService.getActiveProviderName() === prov.name 
                            ? 'bg-purple-600 border-purple-500 text-white shadow-md' 
                            : 'border-slate-800 bg-slate-950 hover:bg-slate-900 text-slate-400'
                        }`}
                      >
                        {prov.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-950/20 border border-slate-850 rounded-xl p-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Etkileşimli Mağaza Simülasyonu (Ürün Verme)</span>
                  <div className="grid grid-cols-2 gap-2 mt-2 max-h-36 overflow-y-auto no-scrollbar">
                    {PRODUCT_CATALOG.map(prod => (
                      <div key={prod.id} className="flex justify-between items-center bg-slate-950/80 border border-slate-850 px-2.5 py-1.5 rounded-lg">
                        <div className="flex flex-col max-w-[70%]">
                          <span className="text-[10px] font-bold text-slate-200 truncate">{prod.name}</span>
                          <span className="text-[8px] text-slate-500">${prod.priceUSD} USD</span>
                        </div>
                        <button
                          onClick={async () => {
                            await billingService.buyProduct(prod.id);
                            setEcoState(economyService.getState());
                            onStateChangeTrigger();
                          }}
                          className="px-2 py-1 bg-slate-800 hover:bg-purple-900 hover:text-white text-[9px] font-bold border border-slate-700/60 rounded-md cursor-pointer"
                        >
                          Alımı Simüle Et
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* FIREBASE AUTH & CLOUD SAVE */}
            {activeTab === 'firebase' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Firebase Bulut Çekirdek Durumu</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Gerçek Firestore Veritabanı belge düğümleri denetleniyor</p>
                </div>

                <div className="bg-slate-950/40 border border-slate-800 p-4 rounded-xl flex flex-col gap-3">
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Firebase Çekirdek Yapılandırması:</span>
                    <span className={firebaseService.getFirebaseEnabled() ? "text-emerald-400 font-bold" : "text-amber-400 font-bold"}>
                      {firebaseService.getFirebaseEnabled() ? "🟢 GERÇEK FIREBASE BAĞLI" : "⚠️ TEST MODU ETKİN"}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Kimliği Doğrulanmış Oyuncu UID:</span>
                    <span className="text-indigo-400 max-w-sm truncate font-black">
                      {firebaseService.getCurrentUser()?.uid || 'anonymous_guest_player_mock'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Firebase Kimlik Doğrulama Sağlayıcısı:</span>
                    <span className="text-slate-200">Google ile Giriş</span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Firestore Bağlantısı:</span>
                    <span className="text-slate-200 uppercase">{firebaseService.getConnectionStatus()}</span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Firestore Bulut Kaydı:</span>
                    <span className="text-slate-200">Koleksiyon: "/users_cities"</span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-mono border-t border-slate-800 pt-2.5 mt-1">
                    <span className="text-slate-400">Bu oturumda eşitlenen bulut kayıtları:</span>
                    <span className="text-white font-bold">{cloudService.getSyncStats().syncCount}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-slate-400">Son Firestore belge yüklemesi:</span>
                    <span className="text-white">
                      {cloudService.getSyncStats().lastSyncTime > 0 
                        ? new Date(cloudService.getSyncStats().lastSyncTime).toLocaleTimeString() 
                        : 'Hiç'
                      }
                    </span>
                  </div>
                </div>

                {fbCheckMsg && (
                  <div className="text-xs font-mono text-cyan-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2">
                    {fbCheckMsg}
                  </div>
                )}

                <div className="flex gap-2">
                  <button 
                    onClick={async () => {
                      analyticsService.trackEvent('manual_cloud_sync_started');
                      const user = await firebaseService.signInWithGoogle();
                      setFbCheckMsg(
                        user
                          ? `${user.email || user.uid} olarak giriş yapıldı`
                          : 'Google ile giriş iptal edildi veya kullanılamıyor.'
                      );
                      onStateChangeTrigger();
                    }}
                    className="flex-1 bg-indigo-600/30 border border-indigo-900/30 hover:bg-indigo-600/40 text-indigo-300 py-2.5 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Google ile Giriş Yap
                  </button>
                  <button 
                    onClick={async () => {
                      try {
                        const snap = await cloudService.loadCityFromCloud();
                        setFbCheckMsg(
                          snap
                            ? `Bulut kaydı bulundu! Kayıt tarihi: ${new Date(snap.savedAt).toLocaleString()}`
                            : 'Mevcut hesap için bulut kaydı bulunamadı.'
                        );
                      } catch (err) {
                        setFbCheckMsg(err instanceof Error ? err.message : 'Firestore sorgusu başarısız oldu.');
                      }
                    }}
                    className="flex-1 bg-emerald-600/30 border border-emerald-900/30 hover:bg-emerald-600/40 text-emerald-300 py-2.5 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Firestore Kayıt Belgesini Sorgula
                  </button>
                </div>
              </div>
            )}

            {/* REMOTE CONFIG & PUSH */}
            {activeTab === 'config' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Firebase Uzaktan Yapılandırma Değişkenleri</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Kod güncellemesi yayınlamadan denge parametrelerini anlık olarak düzenleyin</p>
                </div>

                <div className="bg-slate-950/40 border border-slate-800 p-4 rounded-xl flex flex-col gap-4">
                  {/* Reward config */}
                  <div className="flex flex-col gap-2 border-b border-slate-800 pb-3">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Reklam Altın Ödülü</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="100"
                        max="2500"
                        step="100"
                        value={rcValues.rewardAmounts.coinsAd}
                        onChange={e => handleUpdateRcValue('rewardAmounts', 'coinsAd', parseInt(e.target.value))}
                        className="flex-1 accent-indigo-500 h-1"
                      />
                      <span className="text-xs text-slate-200 font-mono w-16 text-right">{rcValues.rewardAmounts.coinsAd} Altın</span>
                    </div>
                  </div>

                  {/* Daily Reward config */}
                  <div className="flex flex-col gap-2 border-b border-slate-800 pb-3">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Günlük Ödül Temel Altını</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="200"
                        max="5000"
                        step="100"
                        value={rcValues.rewardAmounts.coinsDaily}
                        onChange={e => handleUpdateRcValue('rewardAmounts', 'coinsDaily', parseInt(e.target.value))}
                        className="flex-1 accent-indigo-500 h-1"
                      />
                      <span className="text-xs text-slate-200 font-mono w-16 text-right">{rcValues.rewardAmounts.coinsDaily} Altın</span>
                    </div>
                  </div>

                  {/* Building price multiplier example */}
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Bina Temel Maliyeti: Ticari Bölge</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="500"
                        max="5000"
                        step="100"
                        value={rcValues.buildingPrices.Commercial}
                        onChange={e => handleUpdateRcValue('buildingPrices', 'Commercial', parseInt(e.target.value))}
                        className="flex-1 accent-indigo-500 h-1"
                      />
                      <span className="text-xs text-slate-200 font-mono w-14 text-right">${rcValues.buildingPrices.Commercial}</span>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        configService.resetToDefaults();
                        setRcValues(configService.getAll());
                      }}
                      className="text-[10px] uppercase font-bold text-slate-400 bg-slate-900 border border-slate-800 px-3 py-1 hover:bg-slate-850 rounded-lg cursor-pointer ml-auto"
                    >
                      Varsayılan Ayarlara Sıfırla
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Firebase Cloud Messaging (Simüle Bildirimler)</h3>
                  <p className="text-[10px] text-slate-400 font-mono">İstemci uygulama kuyruğuna test bildirim yükleri gönderin</p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <button onClick={() => handlePushNotif('daily')} className="flex items-center gap-2 px-3 py-2 border border-slate-850 bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                    🎁 Günlük Ödül Bildirimi
                  </button>
                  <button onClick={() => handlePushNotif('build')} className="flex items-center gap-2 px-3 py-2 border border-slate-850 bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-indigo-400" />
                    🏗️ İnşaat Bitti Bildirimi
                  </button>
                  <button onClick={() => handlePushNotif('season')} className="flex items-center gap-2 px-3 py-2 border border-slate-850 bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-emerald-400" />
                    🎉 Sezon Etkinliği Bildirimi
                  </button>
                  <button onClick={() => handlePushNotif('promo')} className="flex items-center gap-2 px-3 py-2 border border-slate-850 bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-purple-400" />
                    💎 Sınırlı İndirim Bildirimi
                  </button>
                  <button onClick={() => handlePushNotif('inactive')} className="flex items-center gap-2 px-3 py-2 border border-slate-850 bg-slate-950/60 hover:bg-slate-950 text-slate-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-red-400" />
                    👥 Geri Dönüş Hatırlatıcısı
                  </button>
                  <button onClick={() => { notificationService.requestPermission(); }} className="flex items-center gap-2 px-3 py-2 border border-indigo-900/30 bg-indigo-950/20 hover:bg-indigo-950/40 text-indigo-300 text-[10px] font-bold rounded-lg cursor-pointer">
                    <Bell className="w-3.5 h-3.5 text-indigo-400" />
                    Bildirim İzni İste
                  </button>
                </div>

                <div className="h-28 overflow-y-auto border border-slate-800 bg-slate-950/90 rounded-xl p-3 font-mono text-[10px] flex flex-col gap-1.5 no-scrollbar">
                  {notifLogs.length === 0 ? (
                    <div className="text-slate-600 text-center py-4 italic">Bu oturumda simüle edilmiş anlık bildirim tetiklenmedi.</div>
                  ) : (
                    notifLogs.map((n, index) => (
                      <div key={n.id || index} className="flex gap-2 text-slate-300 border-b border-slate-900 pb-1">
                        <span className="text-indigo-400">[{new Date(n.timestamp).toLocaleTimeString()}]</span>
                        <span className="text-amber-400 font-bold">[{n.category.toUpperCase()}]</span>
                        <span className="text-slate-200 font-bold">{n.title}:</span>
                        <span className="text-slate-400">{n.body}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* FEATURE TOGGLE SWITCH (PHASE 9) */}
            {activeTab === 'toggles' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">Hizmet Özellik Anahtarı Kontrolleri</h3>
                  <p className="text-[10px] text-slate-400 font-mono">Arka plan altyapılarını gerçek zamanlı açın/kapatın. İzole yerel tanılama için kullanışlıdır.</p>
                </div>

                <div className="bg-slate-950/30 border border-slate-800 rounded-xl p-4 flex flex-col gap-3.5">
                  {[
                    { key: 'ga', label: 'Google Analytics 4 olay takibi', val: servGA },
                    { key: 'crashlytics', label: 'Firebase Crashlytics otomatik raporlama', val: servCrashlytics },
                    { key: 'ads', label: 'Reklam Aracılığı (Ödüllü Reklamlar)', val: servAds },
                    { key: 'notif', label: 'Anlık Bildirimler (FCM simülasyon kanalları)', val: servNotif },
                    { key: 'firebase', label: 'Firebase çekirdek kimlik bilgileri ve bağlantı katmanı', val: servFirebase }
                  ].map(item => (
                    <div key={item.key} className="flex items-center justify-between border-b border-slate-850 pb-2.5 last:border-0 last:pb-0">
                      <span className="text-xs text-slate-200 font-medium">{item.label}</span>
                      <button
                        onClick={() => handleServiceToggle(item.key, !item.val)}
                        className={`w-14 h-6.5 rounded-full p-1 transition-all flex items-center cursor-pointer ${
                          item.val ? 'bg-indigo-600 justify-end' : 'bg-slate-800 justify-start'
                        }`}
                      >
                        <div className="w-4.5 h-4.5 bg-white rounded-full shadow-md"></div>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-3 border-t border-slate-800 bg-slate-950/80 text-[10px] text-slate-500 font-mono flex justify-between items-center shrink-0">
          <span>SDK Korumalı Alanı Etkin</span>
          <span>AUTHERION v2.0.0</span>
        </div>
      </div>
    </div>
  );
};
export default DevDashboard;
