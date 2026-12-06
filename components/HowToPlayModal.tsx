/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Layers, X } from 'lucide-react';
import { getLevelModifiers, getLevelObjectives } from '../constants';

interface HowToPlayModalProps {
  currentLevel?: number;
  builtTiles?: number;
  population?: number;
  approval?: number;
  defense?: number;
  initialTab?: 'guide' | 'levels';
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  currentLevel = 1,
  builtTiles = 0,
  population = 0,
  approval = 70,
  defense = 10,
  initialTab = 'guide',
  onClose,
}) => {
  const [tab, setTab] = useState<'guide' | 'levels'>(initialTab);
  const currentReq = getLevelObjectives(currentLevel);
  const roadmap = Array.from({ length: 5 }, (_, idx) =>
    getLevelObjectives(Math.max(1, currentLevel - 1) + idx)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/85 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                Nasıl Oynanır ve Seviye Rehberi
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 truncate">
                Seviye {currentLevel} · {currentReq.eraName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Rehberi kapat"
            className="w-11 h-11 rounded-full border border-slate-600 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Tabs */}
        <div className="px-4 pt-3 sm:px-6 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('guide')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'guide'
                ? 'bg-cyan-600 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Nasıl Oynanır
          </button>
          <button
            type="button"
            onClick={() => setTab('levels')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              tab === 'levels'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            Seviye Yol Haritası
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto no-scrollbar space-y-4">
          {tab === 'guide' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="text-sm font-bold text-cyan-300">01. İnşa Et ve Gezin</div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    Alt panelden bir yapı seçin ve yerleştirmek için herhangi bir yeşil karoya
                    dokunun. Kamerayı hareket ettirmek için tek parmakla sürükleyin ve yakınlaştırmak
                    için kıstırın.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="text-sm font-bold text-emerald-300">02. Akıllı Yerleşim Kombinasyonları</div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    Günlük +2 Nüfus için <strong>Evleri Parkların yanına</strong>, +%30 gelir için{' '}
                    <strong>Dükkanları Yolların/Evlerin yanına</strong> ve +5 Savunma için{' '}
                    <strong>Garnizonları Yolların yanına</strong> yerleştirin. Fabrikaları Evlerden
                    uzak tutun.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="text-sm font-bold text-amber-300">03. Ticaret, Savunma ve Oylar</div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    Günlük Ticaret Paktları imzalamak veya Seviye 3’te akın başlatmak için{' '}
                    <strong>Menü → Dünya</strong> bölümünü açın. Şehir geneli bonuslar için Seviye
                    15’ten itibaren Başkanlık Seçimlerinde oy kullanın.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                  <div className="text-sm font-bold text-indigo-300">04. Seviye Hedeflerini Tamamla</div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    Her seviye, bir sonraki Çağın kilidini açmak ve Altın + Mücevher kazanmak için
                    gereken <strong>İnşa Edilen Karo</strong> ve <strong>Vatandaş</strong>{' '}
                    sayısını gösterir.
                  </p>
                </div>
              </div>

              {/* Current Level Checklist */}
              <div className="p-4 rounded-xl bg-slate-950/85 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-white">
                    Mevcut Hedef: Seviye {currentReq.level} ({currentReq.eraName})
                  </span>
                  <span className="font-mono text-emerald-300 font-bold">
                    +${(1000 + currentReq.level * 500).toLocaleString()} · +{25 * currentReq.level} Mücevher
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm tabular-nums">
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-xs text-slate-300">İnşa Edilen Karo</div>
                    <div
                      className={`font-mono font-bold ${
                        builtTiles >= currentReq.targetTiles ? 'text-emerald-400' : 'text-white'
                      }`}
                    >
                      {builtTiles}/{currentReq.targetTiles}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-xs text-slate-300">Vatandaşlar</div>
                    <div
                      className={`font-mono font-bold ${
                        population >= currentReq.targetPopulation
                          ? 'text-emerald-400'
                          : 'text-sky-300'
                      }`}
                    >
                      {population}/{currentReq.targetPopulation}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-xs text-slate-300">Memnuniyet</div>
                    <div className="font-mono font-bold text-cyan-300">%{approval}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-xs text-slate-300">Savunma</div>
                    <div className="font-mono font-bold text-indigo-300">{defense}</div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {roadmap.map((req) => {
                const mods = getLevelModifiers(req.level);
                const isCurrent = req.level === currentLevel;
                const isCompleted = req.level < currentLevel;
                return (
                  <div
                    key={req.level}
                    className={`p-4 rounded-xl border space-y-2 transition-colors ${
                      isCurrent
                        ? 'bg-emerald-950/40 border-emerald-500/60'
                        : isCompleted
                          ? 'bg-slate-950/45 border-slate-800 opacity-80'
                          : 'bg-slate-950/75 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {isCompleted && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                        <span className="text-sm sm:text-base font-bold text-white">
                          Seviye {req.level}: {req.eraName}
                        </span>
                        {isCurrent && (
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                            · Aktif
                          </span>
                        )}
                      </div>
                      <span className="text-xs sm:text-sm font-mono font-bold text-amber-300 tabular-nums">
                        Ödül: +${(1000 + req.level * 500).toLocaleString()} · +{25 * req.level} Mücevher
                      </span>
                    </div>

                    <p className="text-sm text-slate-100 leading-relaxed">{req.purpose}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-200 tabular-nums">
                      <span>
                        Karo: <strong className="font-mono text-white">{req.targetTiles}</strong>
                      </span>
                      <span>
                        Vatandaş:{' '}
                        <strong className="font-mono text-sky-300">
                          {req.targetPopulation.toLocaleString()}
                        </strong>
                      </span>
                    </div>

                    <div className="text-xs text-slate-300 tabular-nums">
                      Maliyet %{Math.round(mods.costMultiplier * 100)} · Bakım $
                      {mods.upkeepPerBuilding}/bina · Kayalar {mods.obstacleCount} · Rakipler %
                      {Math.round(mods.neighborPowerScale * 100)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
