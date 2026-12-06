/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { Globe, Handshake, Shield, Swords, Gift, Lock, Maximize2, Trophy, Users, Check, X } from 'lucide-react';
import { MultiplayerMode, NeighborCity, WorldCitySummary } from '../types';
import { localizeNeighborDisplay } from '../constants';
import { Language, useLanguage } from '../services/i18n';

interface WorldModalProps {
  neighbors: NeighborCity[];
  cityDefense: number;
  militiaBonus: number;
  money: number;
  warsWon: number;
  level: number;
  warUnlocked?: boolean;
  onLockedAction?: (msg: string) => void;
  onToggleTrade: (neighborId: string) => void;
  onSendGift: (neighborId: string) => void;
  onDeclareWar: (neighborId: string) => void;
  onLaunchRaid: (neighborId: string) => void;
  onNegotiatePeace: (neighborId: string) => void;
  onMobilizeMilitia: () => void;
  onClose: () => void;
  // Global World PvP/Trade/Leaderboard Props
  multiplayerMode?: MultiplayerMode;
  worldMe?: WorldCitySummary | null;
  worldCities?: WorldCitySummary[];
  onWorldProposeTrade?: (cityId: string) => void;
  onWorldAcceptTrade?: (cityId: string) => void;
  onWorldDeclineTrade?: (cityId: string) => void;
  onWorldEndTrade?: (cityId: string) => void;
  onWorldSendGift?: (cityId: string) => void;
  onWorldDeclareWar?: (cityId: string) => void;
  onWorldLaunchRaid?: (cityId: string) => void;
  onWorldNegotiatePeace?: (cityId: string) => void;
}

const NEIGHBOR_QUIPS: Record<Language, Record<string, { peace: string; war: string }>> = {
  tr: {
    aurelia: {
      peace: '"Ticaret filomuz AUTHERION ile istikrarlı ticaret yolları açmaya hazır."',
      war: '"Liman ablukaları sürerken tüm ticari sevkiyatlar askıya alındı."',
    },
    ironpeak: {
      peace: '"Düzeni güç korur. Çevrenizi güvende tutun ve sınırlarımıza saygı gösterin."',
      war: '"Garnizon birliklerimiz seferber edildi. Şehir savunmanızı hazırlayın."',
    },
    verdant: {
      peace: '"Tarım fazlamız adil ticaret paktlarıyla büyüyen şehirlere destek olabilir."',
      war: '"Vadi muhafızlarımız sınırlarımızı korumak üzere göreve çağrıldı."',
    },
    obsidian: {
      peace: '"Sanayi rafinerilerimiz güvenilir ortaklara güçlü günlük ticaret getirisi sunar."',
      war: '"Aktif savaş direktifleri kapsamında tüm ticari ihracat donduruldu."',
    },
  },
  en: {
    aurelia: {
      peace: '"Our merchant fleet stands ready to open steady shipping lanes with AUTHERION."',
      war: '"All commercial shipments remain suspended under port blockades."',
    },
    ironpeak: {
      peace: '"Strength maintains order. Keep your perimeter secure and respect our borders."',
      war: '"Our garrison regiments are mobilized. Prepare your city defenses."',
    },
    verdant: {
      peace: '"Our harvest surplus can sustain growing cities through fair trade pacts."',
      war: '"Our valley wardens have been called to defend our borders."',
    },
    obsidian: {
      peace: '"Our industrial refineries offer strong daily trade returns for reliable partners."',
      war: '"All trade exports are frozen under active war directives."',
    },
  },
};

export const WorldModal: React.FC<WorldModalProps> = ({
  neighbors,
  cityDefense,
  militiaBonus,
  money,
  warsWon,
  level,
  warUnlocked = true,
  onLockedAction,
  onToggleTrade,
  onSendGift,
  onDeclareWar,
  onLaunchRaid,
  onNegotiatePeace,
  onMobilizeMilitia,
  onClose,
  multiplayerMode = 'none',
  worldMe = null,
  worldCities = [],
  onWorldProposeTrade,
  onWorldAcceptTrade,
  onWorldDeclineTrade,
  onWorldEndTrade,
  onWorldSendGift,
  onWorldDeclareWar,
  onWorldLaunchRaid,
  onWorldNegotiatePeace,
}) => {
  const { lang, t } = useLanguage();
  const [worldTab, setWorldTab] = useState<'players' | 'neighbors'>(
    multiplayerMode === 'world' ? 'players' : 'neighbors'
  );
  const [lockedBanner, setLockedBanner] = useState<string | null>(null);
  const [expandedCity, setExpandedCity] = useState<NeighborCity | null>(null);
  const giftCost = 250;
  const militiaCost = 200;
  const peaceCost = 300 * level;
  const pvpPeaceCost = Math.max(150, 200 * level);

  const triggerWarLockedHint = () => {
    const msg = t(
      'İmparatorluk Savaşı ve Akınlar Seviye 3 (İmparatorluk Sınırı) ile açılır. Seviye 2’de Ticaret Paktları ve Diplomatik Hediyeler kullanın!',
      'Imperial War and Raids unlock at Level 3 (Imperial Frontier). Use Trade Pacts and Diplomatic Gifts in Level 2!'
    );
    setLockedBanner(msg);
    onLockedAction?.(msg);
  };

  const activeTradeIncome = neighbors.reduce(
    (sum, n) => sum + (n.tradeActive && !n.atWar ? n.tradeDailyCoins : 0),
    0
  );

  const getRelationLabel = (city: NeighborCity) => {
    if (city.atWar) return { text: t('Savaşta', 'At War'), cls: 'text-red-400' };
    if (city.relation >= 70) return { text: t('Dostane', 'Friendly'), cls: 'text-emerald-400' };
    if (city.relation >= 40) return { text: t('Tarafsız', 'Neutral'), cls: 'text-sky-300' };
    return { text: t('Düşmanca', 'Hostile'), cls: 'text-amber-400' };
  };

  const dayUnit = t('g', 'd');
  const localizedExpandedCity = expandedCity ? localizeNeighborDisplay(expandedCity, lang) : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-4xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white leading-tight truncate">
                {t('Diplomasi, Ticaret ve Savaş', 'Diplomacy, Trade & War')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 tabular-nums truncate">
                {t('Svy', 'Lvl')} {level} · ${money.toLocaleString()} ·{' '}
                {t(`Kazanılan Savaş: ${warsWon}`, `Wars Won: ${warsWon}`)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t('Diplomasi panelini kapat', 'Close diplomacy modal')}
            className="w-11 h-11 rounded-xl border border-slate-600 hover:bg-slate-800 text-slate-100 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* City Military & Trade Summary Strip */}
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-b border-slate-800 bg-slate-950/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-sm tabular-nums">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-400" />
              <span className="text-slate-300">{t('Savunma:', 'Defense:')}</span>
              <span className="font-mono font-bold text-white">
                {cityDefense}
                {militiaBonus > 0 ? ` (+${militiaBonus})` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Handshake className="w-4 h-4 text-emerald-400" />
              <span className="text-slate-300">{t('Ticaret:', 'Trade:')}</span>
              <span className="font-mono font-bold text-emerald-300">+${activeTradeIncome}/{dayUnit}</span>
            </div>
          </div>

          <button
            onClick={onMobilizeMilitia}
            disabled={money < militiaCost}
            className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              money >= militiaCost
                ? 'bg-indigo-600/25 hover:bg-indigo-600/40 border-indigo-400/50 text-indigo-100 cursor-pointer'
                : 'bg-slate-800/50 border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            {t(
              `Milis Seferber Et (+10 Sav · $${militiaCost})`,
              `Mobilize Militia (+10 Def · $${militiaCost})`
            )}
          </button>
        </div>

        {multiplayerMode === 'world' && (
          <div className="px-4 sm:px-6 py-2.5 bg-slate-950/80 border-b border-slate-800 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWorldTab('players')}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                worldTab === 'players'
                  ? 'bg-cyan-600 border-cyan-400 text-white shadow-md'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {t(
                  `Dünya Oyuncuları (${worldCities.length})`,
                  `World Players (${worldCities.length})`
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setWorldTab('neighbors')}
              className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                worldTab === 'neighbors'
                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-md'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>{t('Komşu Adalar (YZ)', 'Neighbor Islands (NPC)')}</span>
            </button>
          </div>
        )}

        {multiplayerMode === 'world' && worldTab === 'players' ? (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
            {/* My Global Leaderboard Card */}
            {worldMe && (() => {
              const allRanked = [worldMe, ...worldCities].sort((a, b) => b.score - a.score);
              const myRank = Math.max(1, allRanked.findIndex((c) => c.cityId === worldMe.cityId) + 1);
              const activePvpTrades = worldCities.filter(
                (c) => c.relationWithMe.status === 'trade_active'
              ).length;
              return (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-cyan-950/70 via-slate-900 to-indigo-950/70 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono font-black text-base flex items-center gap-1.5">
                      <Trophy className="w-4 h-4" />
                      <span>#{myRank}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-sm sm:text-base text-white truncate">
                        {worldMe.cityName}{' '}
                        <span className="text-xs font-normal text-cyan-300">
                          ({worldMe.mayorName})
                        </span>
                      </div>
                      <div className="text-xs text-slate-300 tabular-nums">
                        {t('Puan', 'Score')}: <strong className="text-white">{worldMe.score.toLocaleString()}</strong> ·{' '}
                        {t('Oyuncu Ticareti', 'Player Trades')}:{' '}
                        <strong className="text-emerald-300">{activePvpTrades} (+${activePvpTrades * 45}/{dayUnit})</strong>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {worldCities.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                <Users className="w-8 h-8 text-cyan-400 mx-auto" />
                <div className="text-sm font-bold text-white">
                  {t('Diğer Dünya Oyuncuları Bekleniyor', 'Waiting for Other World Players')}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                  {t(
                    'Oyun bağlantısını arkadaşlarınızla veya başka bir tarayıcı sekmesinde paylaşın — katılan tüm şehirler anında burada görünür ve ticaret/savaş yapılabilir.',
                    'Share the game link with friends or open another browser tab — every city joining online appears live here for competition, trade, and war.'
                  )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {[...worldCities]
                  .sort((a, b) => b.score - a.score)
                  .map((rival) => {
                    const rel = rival.relationWithMe;
                    const allRanked = worldMe
                      ? [worldMe, ...worldCities].sort((a, b) => b.score - a.score)
                      : [...worldCities].sort((a, b) => b.score - a.score);
                    const rank = Math.max(
                      1,
                      allRanked.findIndex((c) => c.cityId === rival.cityId) + 1
                    );

                    const statusBadge =
                      rel.status === 'war'
                        ? { text: t('Savaşta', 'At War'), cls: 'text-red-300 bg-red-950/60 border-red-500/40' }
                        : rel.status === 'trade_active'
                          ? { text: t('Ticaret Paktı', 'Trade Pact'), cls: 'text-emerald-300 bg-emerald-950/60 border-emerald-500/40' }
                          : rel.status === 'trade_pending_in'
                            ? { text: t('Ticaret Teklifi!', 'Trade Offer!'), cls: 'text-amber-200 bg-amber-950/60 border-amber-400/50' }
                            : rel.status === 'trade_pending_out'
                              ? { text: t('Teklif Gönderildi', 'Offer Sent'), cls: 'text-cyan-200 bg-cyan-950/60 border-cyan-500/40' }
                              : { text: `${t('İlişki', 'Relation')} ${rel.relation}/100`, cls: 'text-slate-200 bg-slate-800/80 border-slate-700' };

                    return (
                      <div
                        key={rival.cityId}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3.5 ${
                          rel.status === 'war'
                            ? 'bg-red-950/25 border-red-700/60'
                            : rel.status === 'trade_active'
                              ? 'bg-emerald-950/20 border-emerald-700/50'
                              : 'bg-slate-950/75 border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-black px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                                  #{rank}
                                </span>
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    rival.online ? 'bg-emerald-400' : 'bg-slate-500'
                                  }`}
                                  title={rival.online ? t('Çevrimiçi', 'Online') : t('Çevrimdışı', 'Offline')}
                                />
                                <h3 className="text-base font-bold text-white truncate">
                                  {rival.cityName}
                                </h3>
                              </div>
                              <div className="text-xs text-slate-300 mt-1 truncate">
                                {rival.mayorName} · {t('Svy', 'Lvl')} {rival.cityLevel} ·{' '}
                                {rival.online ? t('Çevrimiçi', 'Online') : t('Yakın Zamanda', 'Recent')}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-2 py-1 rounded-lg border whitespace-nowrap shrink-0 ${statusBadge.cls}`}
                            >
                              {statusBadge.text}
                            </span>
                          </div>

                          <div className="mt-3 pt-2.5 border-t border-slate-800/80 grid grid-cols-4 gap-2 text-xs tabular-nums">
                            <div>
                              <div className="text-slate-400">{t('Puan', 'Score')}</div>
                              <div className="font-mono font-bold text-amber-300">
                                {rival.score.toLocaleString()}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">{t('Nüfus', 'Pop')}</div>
                              <div className="font-mono font-bold text-sky-300">
                                {rival.population.toLocaleString()}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">{t('Savunma', 'Defense')}</div>
                              <div className="font-mono font-bold text-indigo-300">
                                {rival.defense}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">{t('Hazine', 'Treasury')}</div>
                              <div className="font-mono font-bold text-emerald-300">
                                ${rival.money.toLocaleString()}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Player-to-Player Actions */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {rel.status === 'war' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onWorldLaunchRaid?.(rival.cityId)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>{t('Akın Başlat', 'Launch Raid')}</span>
                              </button>
                              <button
                                type="button"
                                disabled={money < pvpPeaceCost}
                                onClick={() => onWorldNegotiatePeace?.(rival.cityId)}
                                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border ${
                                  money >= pvpPeaceCost
                                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white cursor-pointer'
                                    : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                {t('Barış', 'Peace')} (${pvpPeaceCost})
                              </button>
                            </>
                          ) : rel.status === 'trade_pending_in' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onWorldAcceptTrade?.(rival.cityId)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{t('Ticareti Kabul Et (+$45/g)', 'Accept Trade (+$45/d)')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onWorldDeclineTrade?.(rival.cityId)}
                                className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 cursor-pointer"
                              >
                                {t('Reddet', 'Decline')}
                              </button>
                            </>
                          ) : rel.status === 'trade_pending_out' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onWorldEndTrade?.(rival.cityId)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-200 cursor-pointer"
                              >
                                {t('Teklifi İptal Et', 'Cancel Offer')}
                              </button>
                              <button
                                type="button"
                                onClick={() => onWorldDeclareWar?.(rival.cityId)}
                                className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-red-900/35 hover:bg-red-900/60 border border-red-700/50 text-red-200 flex items-center gap-1.5 cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>{t('Savaş', 'War')}</span>
                              </button>
                            </>
                          ) : rel.status === 'trade_active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onWorldEndTrade?.(rival.cityId)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Handshake className="w-3.5 h-3.5" />
                                <span>{t('Ticareti Bitir', 'End Trade')}</span>
                              </button>
                              <button
                                type="button"
                                disabled={money < giftCost}
                                onClick={() => onWorldSendGift?.(rival.cityId)}
                                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                                  money >= giftCost
                                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white cursor-pointer'
                                    : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                <Gift className="w-3.5 h-3.5" />
                                <span>${giftCost}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onWorldDeclareWar?.(rival.cityId)}
                                className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-red-900/35 hover:bg-red-900/60 border border-red-700/50 text-red-200 flex items-center gap-1.5 cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>{t('Savaş', 'War')}</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onWorldProposeTrade?.(rival.cityId)}
                                className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Handshake className="w-3.5 h-3.5" />
                                <span>{t('Ticaret Teklif Et', 'Offer Trade')}</span>
                              </button>
                              <button
                                type="button"
                                disabled={money < giftCost}
                                onClick={() => onWorldSendGift?.(rival.cityId)}
                                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                                  money >= giftCost
                                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white cursor-pointer'
                                    : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                <Gift className="w-3.5 h-3.5" />
                                <span>{t('Hediye', 'Gift')} ${giftCost}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onWorldDeclareWar?.(rival.cityId)}
                                className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold bg-red-900/35 hover:bg-red-900/60 border border-red-700/50 text-red-200 flex items-center gap-1.5 cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>{t('Savaş Aç', 'War')}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : (
          <>
            {(!warUnlocked || lockedBanner) && (
              <div className="px-4 py-3 sm:px-6 bg-amber-950/55 border-b border-amber-600/50 text-sm text-amber-100 flex items-center gap-2.5 shrink-0 leading-relaxed">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {lockedBanner ??
                    t(
                      'Diplomasi Çağı (Seviye 2): Şimdi Ticaret Paktları imzalayın ve Hediyeler gönderin. İmparatorluk Savaşı Seviye 3’te açılır!',
                      'Age of Diplomacy (Level 2): Sign Trade Pacts and send Gifts now. Imperial War unlocks at Level 3!'
                    )}
                </span>
              </div>
            )}

            {/* Neighbor Cities Grid */}
            <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {neighbors.map((rawCity) => {
            const city = localizeNeighborDisplay(rawCity, lang);
            const status = getRelationLabel(city);
            const canTrade = !city.atWar && city.relation >= 35;
            const quip = NEIGHBOR_QUIPS[lang]?.[city.id]?.[city.atWar ? 'war' : 'peace'];

            return (
              <div
                key={city.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 ${
                  city.atWar
                    ? 'bg-red-950/25 border-red-700/60'
                    : 'bg-slate-950/75 border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">{city.name}</h3>
                      <div className="text-xs sm:text-sm text-slate-300">
                        {city.leader} · {city.specialty}
                      </div>
                    </div>
                    <span className={`text-xs sm:text-sm font-bold whitespace-nowrap ${status.cls}`}>
                      {status.text} ({city.relation}/100)
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedCity(city)}
                    className="w-full text-left mt-2.5 p-2 rounded-lg hover:bg-slate-900/90 transition-colors cursor-pointer group"
                    title={t('Daha büyük okumak için dokunun', 'Tap to read larger')}
                  >
                    <p className="text-sm text-slate-100 leading-relaxed">{city.description}</p>
                    {quip && (
                      <p className="text-xs sm:text-sm italic text-slate-300 mt-1.5 leading-relaxed">
                        {quip}
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 mt-1.5">
                      <Maximize2 className="w-3 h-3" />
                      {t('Daha büyük okumak için metne dokunun', 'Tap text to read larger')}
                    </span>
                  </button>

                  <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-xs sm:text-sm tabular-nums">
                    <div>
                      <div className="text-slate-300">{t('Askeri Güç', 'Military Power')}</div>
                      <div className="font-mono font-bold text-white">
                        {city.militaryPower}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-300">{t('Hazine', 'Treasury')}</div>
                      <div className="font-mono font-bold text-amber-300">
                        ${city.treasury.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-300">{t('Ticaret Paktı', 'Trade Pact')}</div>
                      <div className="font-mono font-bold text-emerald-300">
                        +${city.tradeDailyCoins}/{dayUnit}
                        {city.tradeDailyPop > 0 ? ` · +${city.tradeDailyPop}${t('n', 'p')}` : ''}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!city.atWar ? (
                    <>
                      <button
                        onClick={() => onToggleTrade(city.id)}
                        disabled={!city.tradeActive && !canTrade}
                        className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 ${
                          city.tradeActive
                            ? 'bg-emerald-900/40 hover:bg-emerald-900/60 border border-emerald-600/50 text-emerald-200 cursor-pointer'
                            : canTrade
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                        title={
                          !city.tradeActive && !canTrade
                            ? t('Ticaret paktı imzalamak için 35+ ilişki gerekir', 'Requires 35+ relation to sign trade pact')
                            : ''
                        }
                      >
                        <Handshake className="w-3.5 h-3.5" />
                        <span>
                          {city.tradeActive ? t('Ticareti Bitir', 'End Trade') : t('Ticaret İmzala', 'Sign Trade')}
                        </span>
                      </button>

                      <button
                        onClick={() => onSendGift(city.id)}
                        disabled={money < giftCost}
                        className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                          money >= giftCost
                            ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100 cursor-pointer'
                            : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>{t('Hediye', 'Gift')} ${giftCost}</span>
                      </button>

                      <button
                        onClick={() =>
                          warUnlocked ? onDeclareWar(city.id) : triggerWarLockedHint()
                        }
                        title={
                          warUnlocked
                            ? t(`${city.name} şehrine savaş aç`, `Declare war on ${city.name}`)
                            : t('Seviye 3 (İmparatorluk Sınırı) ile açılır', 'Unlocks at Level 3 (Imperial Frontier)')
                        }
                        className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                          warUnlocked
                            ? 'bg-red-900/30 hover:bg-red-900/55 border-red-700/50 text-red-200'
                            : 'bg-slate-800/70 hover:bg-slate-800 border-slate-600/70 text-slate-300'
                        }`}
                      >
                        {warUnlocked ? (
                          <Swords className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-amber-300" />
                        )}
                        <span>{warUnlocked ? t('Savaş', 'War') : t('Savaş (Svy 3)', 'War (Lvl 3)')}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => onLaunchRaid(city.id)}
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>{t('Akın Başlat', 'Launch Raid')}</span>
                      </button>

                      <button
                        onClick={() => onNegotiatePeace(city.id)}
                        disabled={money < peaceCost}
                        className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          money >= peaceCost
                            ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100 cursor-pointer'
                            : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {t('Barış', 'Peace')} (${peaceCost})
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
            </div>
          </>
        )}
      </div>

      {localizedExpandedCity && (
        <div
          onClick={() => setExpandedCity(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-900 border border-slate-600 rounded-2xl shadow-2xl overflow-hidden text-white"
          >
            <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-300">
                  {localizedExpandedCity.leader} · {localizedExpandedCity.specialty}
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                  {localizedExpandedCity.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpandedCity(null)}
                className="w-11 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 flex items-center justify-center cursor-pointer"
                aria-label={t('Kapat', 'Close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-4">
              <p className="text-lg sm:text-xl text-white leading-relaxed font-medium">
                {localizedExpandedCity.description}
              </p>
              {NEIGHBOR_QUIPS[lang]?.[localizedExpandedCity.id]?.[
                localizedExpandedCity.atWar ? 'war' : 'peace'
              ] && (
                <p className="text-base sm:text-lg italic text-slate-200 leading-relaxed pt-3 border-t border-slate-800">
                  {
                    NEIGHBOR_QUIPS[lang]?.[localizedExpandedCity.id]?.[
                      localizedExpandedCity.atWar ? 'war' : 'peace'
                    ]
                  }
                </p>
              )}
            </div>
            <div className="px-5 py-4 bg-slate-950 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setExpandedCity(null)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-base cursor-pointer"
              >
                {t('Kapat', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
