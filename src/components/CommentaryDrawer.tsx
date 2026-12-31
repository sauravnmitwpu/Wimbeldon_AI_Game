import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { AgentMemory } from '../game/aiAgent';
import type { CommentaryLang } from '../game/constants';

export interface CommentaryEntry {
  id: number;
  en: string;
  hi: string;
  tacticNote: string;
  ragSources: Array<{ id: string; title: string; content: string }>;
  timestamp: string;
  error?: string;
}

interface CommentaryDrawerProps {
  open: boolean;
  onClose: () => void;
  language: CommentaryLang;
  onLanguageChange: (lang: CommentaryLang) => void;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  onToggleVoice: () => void;
  onSpeakEntry: (entry: CommentaryEntry) => void;
  entries: CommentaryEntry[];
  isLoading: boolean;
  aiMemory: AgentMemory;
  nearTeamLabel: string;
  farTeamLabel: string;
}

export const CommentaryDrawer: React.FC<CommentaryDrawerProps> = ({
  open,
  onClose,
  language,
  onLanguageChange,
  voiceEnabled,
  isSpeaking,
  onToggleVoice,
  onSpeakEntry,
  entries,
  isLoading,
  aiMemory,
  nearTeamLabel,
  farTeamLabel,
}) => {
  if (!open) return null;

  const weightLabels: Array<[keyof AgentMemory['weights'], string]> = [
    ['crossCourtTopspin', 'Topspin'],
    ['downTheLineFlat', 'Flat Drive'],
    ['lowGrassSlice', 'Grass Slice'],
    ['dropShot', 'Drop Shot'],
    ['defensiveLob', 'Lob'],
  ];

  return (
    <aside
      aria-label="Commentary and AI Insights"
      className="fixed right-3 sm:right-4 top-16 bottom-4 sm:bottom-20 z-40 w-[340px] max-w-[94vw] flex flex-col rounded-md border shadow-2xl overflow-hidden animate-fade-in bg-[#f7faf6] dark:bg-[#0b2217] border-[#0b3b24]/30 dark:border-[#c9a227]/60 text-[#0e2418] dark:text-[#f8f8f3]"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-2.5 border-b border-black/10 dark:border-white/10"
        style={{ backgroundColor: '#3b1a5a' }}
      >
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-semibold tracking-wide text-[#f8f8f3]">
              Broadcast Commentary
            </h2>
            {isSpeaking && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#c9a227] text-[#0b2619]">
                Speaking
              </span>
            )}
          </div>
          <span className="text-[10px] text-[#ded5e9] truncate max-w-[210px]">
            {nearTeamLabel} vs {farTeamLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={voiceEnabled ? 'Disable spoken commentary' : 'Enable spoken commentary'}
            className={`px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
              voiceEnabled
                ? 'bg-[#c9a227] text-[#0b2619]'
                : 'bg-white/10 text-[#f8f8f3] hover:bg-white/20'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 opacity-80" />}
            <span>{voiceEnabled ? 'Voice' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close commentary panel"
            className="p-1.5 rounded text-[#f8f8f3] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Language Switcher */}
      <div className="flex items-center gap-1 p-2 border-b border-[#0b3b24]/12 dark:border-white/10">
        {(['both', 'en', 'hi'] as CommentaryLang[]).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => onLanguageChange(l)}
            className={`flex-1 py-1.5 text-[11.5px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              language === l
                ? 'bg-[#c9a227] text-[#0b2619]'
                : 'bg-[#0b3b24]/8 dark:bg-white/8 text-[#1d3b2b] dark:text-[#d7dfd9] hover:bg-[#0b3b24]/15 dark:hover:bg-white/15'
            }`}
          >
            {l === 'both' ? 'EN + हिन्दी' : l === 'en' ? 'English' : 'हिन्दी'}
          </button>
        ))}
      </div>

      {/* Commentary Log */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
        {isLoading && (
          <div className="text-[11.5px] text-[#9b760d] dark:text-[#c9a227] px-1">
            Preparing Centre Court commentary call...
          </div>
        )}
        {entries.length === 0 && !isLoading && (
          <p className="text-[12.5px] leading-relaxed text-[#3f594b] dark:text-[#b9c8be]">
            Play a point to generate live English and Hindi Wimbledon commentary grounded in our court rules and physics reference library.
          </p>
        )}
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="pb-3 border-b border-[#0b3b24]/12 dark:border-white/10 last:border-b-0 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] text-[#506b5c] dark:text-[#9eb2a5] font-mono-tabular">
              <span>{entry.timestamp}</span>
              <div className="flex items-center gap-2">
                {entry.ragSources.length > 0 && (
                  <span className="truncate max-w-[140px]">RAG: {entry.ragSources[0].title}</span>
                )}
                {!entry.error && (
                  <button
                    type="button"
                    onClick={() => onSpeakEntry(entry)}
                    aria-label="Speak commentary line"
                    title="Speak aloud"
                    className="p-1 rounded bg-[#0b3b24]/10 dark:bg-white/10 hover:bg-[#c9a227] hover:text-[#0b2619] transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            {entry.error ? (
              <p className="text-[12px] text-[#b91c1c] dark:text-[#fca5a5] leading-snug">{entry.error}</p>
            ) : (
              <>
                {(language === 'en' || language === 'both') && entry.en && (
                  <p className="text-[12.5px] leading-snug text-[#0e2418] dark:text-[#f8f8f3] font-medium">
                    {entry.en}
                  </p>
                )}
                {(language === 'hi' || language === 'both') && entry.hi && (
                  <p className="text-[12.5px] leading-snug text-[#5d3d00] dark:text-[#e9dfba]">
                    {entry.hi}
                  </p>
                )}
                {entry.tacticNote && (
                  <p className="text-[11px] leading-snug text-[#466253] dark:text-[#a5bcae]">
                    Tactic: {entry.tacticNote}
                  </p>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {/* Live AI Tactical Policy Weights */}
      <div className="px-3.5 py-2.5 border-t border-[#0b3b24]/12 dark:border-white/10 space-y-1.5 bg-[#e9f0eb] dark:bg-black/30">
        <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-[#8d6b09] dark:text-[#c9a227]">
          <span>AI Shot Policy Weights</span>
          <span className="font-mono-tabular text-[#455e50] dark:text-[#b9c8be]">
            n={aiMemory.samples}
          </span>
        </div>
        <div className="space-y-1">
          {weightLabels.map(([key, label]) => {
            const pct = Math.min(100, Math.round((aiMemory.weights[key] / 1.9) * 100));
            return (
              <div key={key} className="grid grid-cols-[78px_1fr_32px] items-center gap-2 text-[10.5px]">
                <span className="text-[#2b4637] dark:text-[#c8d5cd] truncate">{label}</span>
                <div className="h-1.5 bg-[#0b3b24]/15 dark:bg-white/10 rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: '#c9a227' }}
                  />
                </div>
                <span className="font-mono-tabular text-right text-[#183325] dark:text-[#d8e0da]">
                  {aiMemory.weights[key].toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
