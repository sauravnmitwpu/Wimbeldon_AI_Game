import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { MatchSets } from '../game/constants';

interface MultiplayerModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  matchSets: MatchSets;
  roomCode: string | null;
  statusText: string;
  errorText: string | null;
  opponentConnected: boolean;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  open,
  onClose,
  playerName,
  onPlayerNameChange,
  matchSets,
  roomCode,
  statusText,
  errorText,
  opponentConnected,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
}) => {
  const [joinCode, setJoinCode] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b2619]/55 dark:bg-[#05120c]/80">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-dialog-title"
        className="w-full max-w-md rounded-md border shadow-2xl overflow-hidden animate-fade-in bg-[#f7faf6] dark:bg-[#0e2d1d] border-[#0b3b24]/30 dark:border-[#c9a227]/60 text-[#0e2418] dark:text-[#f8f8f3]"
      >
        <div
          className="flex items-center justify-between px-5 py-3 border-b border-black/10 dark:border-white/10"
          style={{ backgroundColor: '#3b1a5a' }}
        >
          <h2 id="mp-dialog-title" className="font-display text-lg font-semibold text-[#f8f8f3]">
            Centre Court Multiplayer
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multiplayer lobby"
            className="p-1 text-[#f8f8f3] hover:bg-white/10 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="mp-name" className="block text-xs font-medium text-[#2d4838] dark:text-[#cfe0d5]">
              Your Player Name
            </label>
            <input
              id="mp-name"
              type="text"
              maxLength={24}
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              className="w-full px-3 py-2 rounded border text-sm focus:outline-none focus:border-[#c9a227] bg-white dark:bg-black/30 border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3]"
            />
          </div>

          {!roomCode ? (
            <div className="pt-1 flex flex-col gap-3">
              <button
                type="button"
                onClick={onCreateRoom}
                className="w-full py-2.5 rounded font-semibold text-sm transition-colors cursor-pointer bg-[#c9a227] text-[#0b2619] hover:bg-[#d8b43c]"
              >
                Create New Court Room ({matchSets} {matchSets === 1 ? 'Set' : 'Sets'})
              </button>

              <div className="flex items-center gap-2 text-[11px] text-[#526c5d] dark:text-[#9cb1a4]">
                <span className="flex-1 h-px bg-[#0b3b24]/15 dark:bg-white/15" />
                <span>or join friend</span>
                <span className="flex-1 h-px bg-[#0b3b24]/15 dark:bg-white/15" />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim().length >= 2) onJoinRoom(joinCode.trim());
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  aria-label="Court room code"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="CODE"
                  className="flex-1 px-3 py-2 rounded border font-mono-tabular text-sm uppercase tracking-widest focus:outline-none focus:border-[#c9a227] bg-white dark:bg-black/30 border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap bg-[#0b2619] dark:bg-white/15 text-[#f8f8f3] hover:bg-[#17462f] dark:hover:bg-white/25"
                >
                  Join Room
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-3 py-2">
              <div className="p-4 rounded border border-[#c9a227]/50 bg-[#eaf1ec] dark:bg-black/25 text-center space-y-1">
                <div className="text-[11px] uppercase tracking-widest text-[#486353] dark:text-[#b8c9be]">
                  Share Court Code
                </div>
                <div className="font-mono-tabular text-3xl font-bold tracking-[0.22em] text-[#8d6b09] dark:text-[#c9a227]">
                  {roomCode}
                </div>
                <div className="text-xs text-[#2b4536] dark:text-[#d9e5dd] pt-1">
                  {opponentConnected ? 'Opponent joined · Starting match...' : statusText}
                </div>
              </div>
              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-full py-2 rounded text-xs font-semibold cursor-pointer bg-[#0b2619]/10 dark:bg-white/10 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#0b2619]/18 dark:hover:bg-white/18"
              >
                Leave Room
              </button>
            </div>
          )}

          {errorText && (
            <p role="alert" className="text-xs text-[#b91c1c] dark:text-[#fca5a5] text-center">
              {errorText}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
