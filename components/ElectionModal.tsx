/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState } from 'react';
import { X, Vote, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  ActivePolicy,
  ElectionCandidate,
  ElectionFactionId,
  ElectionResult,
} from '../types';
import { ELECTION_CANDIDATES } from '../constants';

interface ElectionModalProps {
  isElectionDay: boolean;
  approval: number;
  daysUntilElection: number;
  activePolicy: ActivePolicy | null;
  money: number;
  projectedSupport: Record<ElectionFactionId, number>;
  lastResult: ElectionResult | null;
  onCastVote: (endorsedId: ElectionFactionId, campaignBoost: boolean) => void;
  onClose: () => void;
}

export const ElectionModal: React.FC<ElectionModalProps> = ({
  isElectionDay,
  approval,
  daysUntilElection,
  activePolicy,
  money,
  projectedSupport,
  lastResult,
  onCastVote,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<ElectionFactionId>(
    activePolicy?.factionId ?? 'green'
  );
  const [campaignBoost, setCampaignBoost] = useState(false);
  const campaignCost = 150;
  const canAffordCampaign = money >= campaignCost;

  const approvalLabel =
    approval >= 70 ? 'Yüksek Destek' : approval >= 45 ? 'Karışık Destek' : 'Düşük Destek';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 shrink-0">
              <Vote className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white leading-tight truncate">
                {isElectionDay ? 'Belediye Başkanlığı Seçimi' : 'Şehir Meclisi ve Halk Desteği'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 tabular-nums">
                Memnuniyet: %{approval} ({approvalLabel}) ·{' '}
                {isElectionDay ? 'Oylama Açık' : `Sonraki seçime ${daysUntilElection} gün`}
              </p>
            </div>
          </div>
          {!isElectionDay && (
            <button
              onClick={onClose}
              aria-label="Seçim panelini kapat"
              className="w-10 h-10 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          {/* Active Policy Summary */}
          {activePolicy && (
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-xs text-slate-400">Mevcut Yönetim</div>
                <div className="text-sm font-semibold text-slate-100">{activePolicy.party}</div>
                <div className="text-xs text-cyan-300 mt-0.5">{activePolicy.bonusSummary}</div>
              </div>
              {activePolicy.taxPenaltyDays > 0 && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-300 tabular-nums">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Vergi Grevi: {activePolicy.taxPenaltyDays} gün kaldı (-%15 vergi)</span>
                </div>
              )}
            </div>
          )}

          {/* Previous Result Banner */}
          {lastResult && !isElectionDay && (
            <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/60 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold text-slate-100">
                  Son Seçim Kazananı: {lastResult.winnerName} ({lastResult.winnerParty})
                </span>
                {lastResult.protestPenalty && (
                  <span className="text-amber-300 font-medium">Düşük Memnuniyet Protestosu</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1 text-xs text-slate-400 tabular-nums">
                {ELECTION_CANDIDATES.map((c) => (
                  <div key={c.id} className="flex justify-between">
                    <span className="truncate">{c.name.split(' ')[0]}</span>
                    <span className="font-mono text-slate-200">%{lastResult.votes[c.id]}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Low Approval Warning */}
          {approval < 35 && (
            <div className="p-4 rounded-xl bg-amber-950/50 border border-amber-600/60 text-sm text-amber-100 flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-1" />
              <span>
                Halk memnuniyeti %35’in altında. Seçim sonrasında 5 günlük vergi grevini önlemek için
                daha fazla Park inşa edin, Dükkanları Evlerle dengeleyin veya karşılıksız akınlardan
                kaçının.
              </span>
            </div>
          )}

          {/* Candidates List */}
          <div className="space-y-3">
            <div className="text-sm font-bold text-slate-100">
              {isElectionDay
                ? 'Gelecek dönem için destekleyeceğiniz adayı seçin:'
                : 'Öngörülen Grup Desteği (şehir düzeninize göre):'}
            </div>

            {ELECTION_CANDIDATES.map((candidate: ElectionCandidate) => {
              const isSelected = selectedId === candidate.id;
              const supportPct = projectedSupport[candidate.id] ?? 33;

              return (
                <button
                  key={candidate.id}
                  type="button"
                  disabled={!isElectionDay}
                  onClick={() => isElectionDay && setSelectedId(candidate.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    isElectionDay ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isSelected && isElectionDay
                      ? 'bg-indigo-950/70 border-indigo-400'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold text-white">{candidate.name}</span>
                        <span className="text-xs sm:text-sm text-slate-300">· {candidate.party}</span>
                      </div>
                      <p className="text-sm text-slate-100 mt-1.5 leading-relaxed">{candidate.platform}</p>
                      <p className="text-xs sm:text-sm font-semibold text-emerald-300 mt-1.5">
                        {candidate.bonusSummary}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-mono font-bold text-white tabular-nums">
                        %{supportPct}
                      </div>
                      <div className="text-xs text-slate-300">Öngörülen</div>
                      {isElectionDay && isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-400 ml-auto mt-1" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Optional Campaign Boost */}
          {isElectionDay && (
            <label
              className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 ${
                canAffordCampaign ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="text-xs font-semibold text-slate-100">
                  Sivil Kampanyayı Finanse Et (desteklenen aday için +%12 oy payı)
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  Maliyet: ${campaignCost} · Mevcut: ${money.toLocaleString()}
                </div>
              </div>
              <input
                type="checkbox"
                checked={campaignBoost && canAffordCampaign}
                disabled={!canAffordCampaign}
                onChange={(e) => setCampaignBoost(e.target.checked)}
                className="w-4 h-4 accent-indigo-500 cursor-pointer"
              />
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-end gap-3 shrink-0">
          {isElectionDay ? (
            <button
              onClick={() => onCastVote(selectedId, campaignBoost && canAffordCampaign)}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Seçim Sonuçlarını Onayla
            </button>
          ) : (
            <button
              onClick={onClose}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kapat
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
