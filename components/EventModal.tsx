/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { ScrollText } from 'lucide-react';
import { CityEventChoice, CityEventDilemma } from '../types';

interface EventModalProps {
  dilemma: CityEventDilemma;
  onSelectChoice: (choice: CityEventChoice) => void;
}

export const EventModal: React.FC<EventModalProps> = ({ dilemma, onSelectChoice }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-lg max-h-[92dvh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-950/60 flex items-center gap-3 shrink-0">
          <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
            <ScrollText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-300">
              Şehir Meclisi Acil Bildirisi
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">{dilemma.title}</h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto">
          <p className="text-base sm:text-lg text-white leading-relaxed">{dilemma.description}</p>

          <div className="space-y-2.5">
            {dilemma.choices.map((choice, idx) => (
              <button
                key={idx}
                onClick={() => onSelectChoice(choice)}
                className="w-full text-left px-4 py-3.5 min-h-[52px] rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 hover:border-amber-400/70 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-4 cursor-pointer group"
              >
                <span className="text-sm sm:text-base font-semibold text-white">
                  {choice.label}
                </span>
                <span className="text-xs sm:text-sm font-mono font-bold text-amber-300 whitespace-nowrap shrink-0 tabular-nums">
                  {choice.effectHint}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
