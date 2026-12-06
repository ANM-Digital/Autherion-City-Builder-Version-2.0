import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { HistoryRecord } from '../types';
import { useLanguage } from '../services/i18n';

interface CityAnalyticsProps {
  history: HistoryRecord[];
  onClose: () => void;
}

const CustomTooltip = ({ active, payload, label, isMoney, dayPrefix, citizensLabel }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-950/95 border border-slate-700/80 p-3 rounded-xl shadow-2xl backdrop-blur-md">
        <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-1">
          {dayPrefix} {label}
        </p>
        <p className={`text-sm font-mono font-black ${isMoney ? 'text-green-400' : 'text-blue-300'}`}>
          {isMoney ? `$${payload[0].value.toLocaleString()}` : `${payload[0].value.toLocaleString()} ${citizensLabel}`}
        </p>
      </div>
    );
  }
  return null;
};

export const CityAnalytics: React.FC<CityAnalyticsProps> = ({ history, onClose }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'money' | 'population'>('money');

  // Compute metrics
  const stats = useMemo(() => {
    if (history.length === 0) {
      return {
        currentMoney: 0,
        moneyGrowth: 0,
        peakMoney: 0,
        currentPop: 0,
        popGrowth: 0,
        peakPop: 0,
      };
    }

    const current = history[history.length - 1];
    const first = history[0];

    const currentMoney = current.money;
    const peakMoney = Math.max(...history.map(h => h.money));
    const moneyGrowth = currentMoney - first.money;

    const currentPop = current.population;
    const peakPop = Math.max(...history.map(h => h.population));
    const popGrowth = currentPop - first.population;

    return {
      currentMoney,
      moneyGrowth,
      peakMoney,
      currentPop,
      popGrowth,
      peakPop,
    };
  }, [history]);

  const chartData = useMemo(() => {
    // Fill up to last 30 days
    return history.slice(-30);
  }, [history]);

  const isMoney = activeTab === 'money';

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-sm pointer-events-auto">
      <div 
        id="analytics-panel"
        className="relative w-full max-w-2xl bg-slate-900/90 border border-slate-700/60 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col max-h-[92dvh] md:max-h-[82dvh] transition-all duration-300 transform scale-100"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800/80 bg-slate-950/40 flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-100 tracking-tight flex items-center gap-2">
              <span>📊</span> {t('Şehir Büyüme Analizi', 'City Growth Analytics')}
            </h2>
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest mt-0.5">
              {t('Son 30 Oyun Günü', 'Last 30 Game Days')}
            </p>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 rounded-full border border-slate-700/80 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors font-bold text-sm cursor-pointer shrink-0"
            title={t('Paneli Kapat', 'Close Panel')}
          >
            ✕
          </button>
        </div>

        {/* Content area */}
        <div className="p-4 sm:p-6 overflow-y-auto no-scrollbar flex-1 flex flex-col gap-4 sm:gap-6">
          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="bg-slate-950/40 border border-slate-800/50 p-3.5 rounded-xl flex flex-col">
              <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                {t('Hazine Zirvesi', 'Treasury Peak')}
              </span>
              <span className="text-lg font-mono font-black text-green-400 mt-1">
                ${stats.peakMoney.toLocaleString()}
              </span>
              <span className={`text-[10px] font-semibold mt-1 font-mono ${stats.moneyGrowth >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {stats.moneyGrowth >= 0 ? '▲' : '▼'} {stats.moneyGrowth >= 0 ? '+' : ''}${stats.moneyGrowth.toLocaleString()} (Net)
              </span>
            </div>

            <div className="bg-slate-950/40 border border-slate-800/50 p-3.5 rounded-xl flex flex-col">
              <span className="text-[9px] uppercase font-bold tracking-widest text-slate-400">
                {t('En Yüksek Nüfus', 'Peak Population')}
              </span>
              <span className="text-lg font-mono font-black text-blue-300 mt-1">
                {stats.peakPop.toLocaleString()}
              </span>
              <span className={`text-[10px] font-semibold mt-1 font-mono ${stats.popGrowth >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {stats.popGrowth >= 0 ? '▲' : '▼'} {stats.popGrowth >= 0 ? '+' : ''}{stats.popGrowth.toLocaleString()} (Net)
              </span>
            </div>
          </div>

          {/* Toggle Tabs */}
          <div className="flex bg-slate-950/80 p-1 rounded-xl border border-slate-800/60 self-center gap-1">
            <button
              onClick={() => setActiveTab('money')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                isMoney 
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-950/40' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <span>💵</span> {t('Hazine', 'Treasury')}
            </button>
            <button
              onClick={() => setActiveTab('population')}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                !isMoney 
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-950/40' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <span>👥</span> {t('Nüfus', 'Population')}
            </button>
          </div>

          {/* Chart Section */}
          <div className="h-56 sm:h-72 w-full bg-slate-950/30 border border-slate-800/40 rounded-xl p-2.5 sm:p-4 flex flex-col justify-center">
            {chartData.length === 0 ? (
              <div className="text-center text-slate-500 font-medium text-xs italic">
                {t(
                  'Grafik verilerinin oluşması için oyun gününün ilerlemesi bekleniyor...',
                  'Waiting for game days to advance to build chart data...'
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop 
                        offset="5%" 
                        stopColor={isMoney ? '#10b981' : '#3b82f6'} 
                        stopOpacity={0.4} 
                      />
                      <stop 
                        offset="95%" 
                        stopColor={isMoney ? '#10b981' : '#3b82f6'} 
                        stopOpacity={0.0} 
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                  <XAxis 
                    dataKey="day" 
                    stroke="#64748b" 
                    fontSize={10} 
                    tickLine={false}
                    axisLine={false}
                    dy={10}
                    label={{ value: t('Gün', 'Day'), position: 'insideBottom', offset: -10, fill: '#64748b', fontSize: 10, fontWeight: 'bold' }}
                  />
                  <YAxis 
                    stroke="#64748b" 
                    fontSize={10} 
                    tickLine={false}
                    axisLine={false}
                    dx={-5}
                    tickFormatter={(value) => {
                      if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
                      if (value >= 1000) return `${(value / 1000).toFixed(0)}k`;
                      return value;
                    }}
                  />
                  <Tooltip
                    content={
                      <CustomTooltip
                        isMoney={isMoney}
                        dayPrefix={t('Gün', 'Day')}
                        citizensLabel={t('vatandaş', 'citizens')}
                      />
                    }
                  />
                  <Area 
                    type="monotone" 
                    dataKey={isMoney ? 'money' : 'population'} 
                    stroke={isMoney ? '#34d399' : '#60a5fa'} 
                    strokeWidth={2.5}
                    fillOpacity={1} 
                    fill="url(#colorValue)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-3 border-t border-slate-800/80 bg-slate-950/20 text-[10px] text-slate-500 font-mono flex justify-between items-center shrink-0">
          <span>{t('AUTHERION Analiz', 'AUTHERION Analytics')}</span>
          <span>
            {t('Güncelleme: Gün', 'Updated: Day')}{' '}
            {stats.currentMoney > 0 ? history[history.length - 1]?.day : 1}
          </span>
        </div>
      </div>
    </div>
  );
};
