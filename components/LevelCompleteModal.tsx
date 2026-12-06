/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { Trophy, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { LevelModifiers, LevelObjectives } from '../types';

interface LevelCompleteModalProps {
  completedLevel: number;
  day: number;
  population: number;
  warsWon: number;
  coinsReward: number;
  gemsReward: number;
  nextModifiers: LevelModifiers;
  completedObjectives: LevelObjectives;
  nextObjectives: LevelObjectives;
  onAdvanceLevel: () => void;
}

export const LevelCompleteModal: React.FC<LevelCompleteModalProps> = ({
  completedLevel,
  day,
  population,
  warsWon,
  coinsReward,
  gemsReward,
  nextModifiers,
  completedObjectives,
  nextObjectives,
  onAdvanceLevel,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/85 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-lg bg-slate-900 border border-emerald-500/40 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <div className="px-4 py-3.5 sm:px-6 sm:py-5 border-b border-slate-800 bg-slate-950/70 flex items-center gap-3 shrink-0">
          <div className="p-2 sm:p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-2xl font-bold text-white leading-tight">
              Seviye {completedLevel} · {completedObjectives.eraName} Tamamlandı
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
              {completedObjectives.targetTiles} inşa edilen karoya ve{' '}
              {completedObjectives.targetPopulation.toLocaleString()} vatandaşa ulaşıldı
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto no-scrollbar">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4 text-center tabular-nums">
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-300 font-medium">Gün</div>
              <div className="text-lg sm:text-xl font-mono font-bold text-white">{day}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-300 font-medium">Vatandaşlar</div>
              <div className="text-lg sm:text-xl font-mono font-bold text-sky-300">
                {population.toLocaleString()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs text-slate-300 font-medium">Kazanılan Savaş</div>
              <div className="text-lg sm:text-xl font-mono font-bold text-amber-300">{warsWon}</div>
            </div>
          </div>

          {/* Rewards */}
          <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm sm:text-base tabular-nums">
            <span className="font-semibold text-emerald-100">Seviye Tamamlama Bonusu</span>
            <span className="font-mono font-bold text-emerald-300">
              +${coinsReward.toLocaleString()} Altın · +{gemsReward} Mücevher
            </span>
          </div>

          {/* Next Age Unlocks Preview */}
          <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-500/50 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-indigo-100">
              <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>
                Seviye {nextModifiers.level} ile Açılanlar — {nextObjectives.eraName}
              </span>
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">{nextObjectives.purpose}</p>
            <ul className="space-y-1.5">
              {nextObjectives.unlockedFeatures.map((feat) => (
                <li key={feat} className="text-sm text-indigo-50 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Next Level Difficulty Preview */}
          <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2">
            <div className="text-sm font-bold text-white">
              Seviye {nextModifiers.level} Ekonomi ve Hedefler
            </div>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs sm:text-sm text-slate-200 tabular-nums">
              <div>
                Hedef Karo:{' '}
                <span className="text-white font-mono font-semibold">{nextObjectives.targetTiles}</span>
              </div>
              <div>
                Hedef Vatandaş:{' '}
                <span className="text-white font-mono font-semibold">
                  {nextObjectives.targetPopulation.toLocaleString()}
                </span>
              </div>
              <div>
                İnşa Maliyeti:{' '}
                <span className="text-white font-mono font-semibold">
                  %{Math.round(nextModifiers.costMultiplier * 100)}
                </span>
              </div>
              <div>
                Kayalık Engeller:{' '}
                <span className="text-white font-mono font-semibold">{nextModifiers.obstacleCount} karo</span>
              </div>
            </div>
          </div>

          <button
            onClick={onAdvanceLevel}
            className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>
              Seviye {nextModifiers.level}’e Geç · {nextObjectives.eraName}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
