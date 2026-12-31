import React from 'react';
import { RefreshCw, Send } from 'lucide-react';
import type { DifficultyLevel, ShotType, TeamTactic } from '../game/constants';

interface TeamControlPanelProps {
  teamName: string;
  teamColor: string;
  sideLabel: 'Near Court' | 'Far Court';
  activePlayersLabel: string;
  difficulty: DifficultyLevel;
  tactic: TeamTactic;
  queuedShot: ShotType | null;
  isServing: boolean;
  onDifficultyChange: (d: DifficultyLevel) => void;
  onTacticChange: (t: TeamTactic) => void;
  onQueueShot: (shot: ShotType) => void;
  onRotatePair: () => void;
  onServeNow: () => void;
}

const TACTIC_ITEMS: Array<{ id: TeamTactic; label: string }> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'serve_volley', label: 'Net Rush' },
  { id: 'baseline', label: 'Baseline' },
  { id: 'aggressive', label: 'Attack' },
];

const SKILL_ITEMS: Array<{ id: DifficultyLevel; label: string }> = [
  { id: 'club', label: 'Club' },
  { id: 'tour', label: 'Tour' },
  { id: 'champion', label: 'Champ' },
];

const SHOT_ITEMS: Array<{ id: ShotType; label: string }> = [
  { id: 'topspin', label: 'Topspin' },
  { id: 'slice', label: 'Slice' },
  { id: 'flat', label: 'Flat' },
  { id: 'lob', label: 'Lob' },
  { id: 'drop', label: 'Drop' },
];

export const TeamControlPanel: React.FC<TeamControlPanelProps> = ({
  teamName,
  teamColor,
  sideLabel,
  activePlayersLabel,
  difficulty,
  tactic,
  queuedShot,
  isServing,
  onDifficultyChange,
  onTacticChange,
  onQueueShot,
  onRotatePair,
  onServeNow,
}) => {
  return (
    <section
      aria-label={`${teamName} controls`}
      className="w-[228px] rounded-md border shadow-xl overflow-hidden select-none bg-[#f7faf6]/95 dark:bg-[#0b2217]/95 border-[#0b3b24]/25 dark:border-white/15 text-[#0e2418] dark:text-[#f8f8f3]"
    >
      {/* Team Header */}
      <div
        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[#f8f8f3]"
        style={{ backgroundColor: teamColor }}
      >
        <div className="min-w-0 leading-tight">
          <div className="text-[11px] font-bold tracking-wide truncate">{teamName}</div>
          <div className="text-[9.5px] opacity-90 truncate">{activePlayersLabel}</div>
        </div>
        <button
          type="button"
          onClick={onRotatePair}
          title={`Rotate ${teamName} players`}
          aria-label={`Rotate ${teamName} players`}
          className="p-1 rounded hover:bg-white/20 cursor-pointer shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-2 space-y-2 text-[10.5px]">
        {/* Tactic Selector */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#466253] dark:text-[#a8beb0]">
              Tactic
            </span>
            <span className="text-[9px] text-[#5c7567] dark:text-[#96ada0]">{sideLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {TACTIC_ITEMS.map((item) => {
              const active = tactic === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTacticChange(item.id)}
                  aria-pressed={active}
                  className={`py-1 px-1.5 rounded font-semibold cursor-pointer transition-colors border ${
                    active
                      ? 'text-[#f8f8f3] border-transparent'
                      : 'bg-[#eaf2ec] dark:bg-black/30 border-[#0b3b24]/15 dark:border-white/10 text-[#1b3627] dark:text-[#d5e0d9] hover:bg-[#dce9e0] dark:hover:bg-white/10'
                  }`}
                  style={active ? { backgroundColor: teamColor } : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* AI Skill Level */}
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#466253] dark:text-[#a8beb0] mb-1">
            AI Level
          </div>
          <div className="grid grid-cols-3 gap-1">
            {SKILL_ITEMS.map((item) => {
              const active = difficulty === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onDifficultyChange(item.id)}
                  aria-pressed={active}
                  className={`py-1 rounded font-semibold cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#c9a227] text-[#0b2619] border-[#c9a227]'
                      : 'bg-[#eaf2ec] dark:bg-black/30 border-[#0b3b24]/15 dark:border-white/10 text-[#1b3627] dark:text-[#d5e0d9] hover:bg-[#dce9e0] dark:hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Call Next Shot */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#466253] dark:text-[#a8beb0]">
              Call Next Shot
            </span>
            {queuedShot && (
              <span className="text-[9px] font-bold uppercase text-[#8d6b09] dark:text-[#e7c962]">
                {queuedShot} queued
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {SHOT_ITEMS.map((item) => {
              const active = queuedShot === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onQueueShot(item.id)}
                  aria-label={`${teamName} call ${item.label}`}
                  className={`py-1 rounded font-semibold cursor-pointer transition-colors border ${
                    active
                      ? 'bg-[#c9a227] text-[#0b2619] border-[#c9a227]'
                      : 'bg-[#eaf2ec] dark:bg-black/30 border-[#0b3b24]/15 dark:border-white/10 text-[#1b3627] dark:text-[#d5e0d9] hover:bg-[#dce9e0] dark:hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onServeNow}
              disabled={!isServing}
              aria-label={`${teamName} serve now`}
              className={`py-1 rounded font-semibold flex items-center justify-center gap-0.5 border transition-colors ${
                isServing
                  ? 'cursor-pointer text-[#f8f8f3] border-transparent hover:opacity-90'
                  : 'opacity-40 cursor-not-allowed bg-[#eaf2ec] dark:bg-black/20 border-[#0b3b24]/10 dark:border-white/10 text-[#4c6758] dark:text-[#8aa194]'
              }`}
              style={isServing ? { backgroundColor: teamColor } : undefined}
            >
              <Send className="w-2.5 h-2.5" />
              <span>Serve</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
