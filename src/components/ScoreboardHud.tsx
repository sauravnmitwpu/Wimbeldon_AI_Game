import React from 'react';
import { formatPointLabel, type MatchScore } from '../game/scoring';

interface ScoreboardHudProps {
  score: MatchScore;
  nearName: string;
  farName: string;
  nearTeamName: string;
  farTeamName: string;
  nearTeamColor: string;
  farTeamColor: string;
  lastSpeedKmh: number;
}

export const ScoreboardHud: React.FC<ScoreboardHudProps> = ({
  score,
  nearName,
  farName,
  nearTeamName,
  farTeamName,
  nearTeamColor,
  farTeamColor,
  lastSpeedKmh,
}) => {
  const rows: Array<{
    side: 'far' | 'near';
    name: string;
    teamName: string;
    teamColor: string;
  }> = [
    { side: 'far', name: farName, teamName: farTeamName, teamColor: farTeamColor },
    { side: 'near', name: nearName, teamName: nearTeamName, teamColor: nearTeamColor },
  ];

  return (
    <div
      data-testid="wimbledon-scoreboard"
      className="select-none overflow-hidden rounded-md shadow-xl border min-w-[295px] sm:min-w-[335px] bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/30 dark:border-[#c9a227]/60 text-[#0e2418] dark:text-[#f8f8f3]"
    >
      {/* Broadcast Top Strip */}
      <div
        className="flex items-center justify-between gap-4 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase"
        style={{ backgroundColor: '#3b1a5a', color: '#f8f8f3' }}
      >
        <span>
          {score.isTiebreak ? `Tie-Break · First to ${score.tiebreakTarget}` : 'Centre Court'}
        </span>
        {lastSpeedKmh > 0 && (
          <span className="font-mono-tabular text-[#e7dec0]">{lastSpeedKmh} km/h</span>
        )}
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[1fr_32px_32px_44px] items-center px-3 pt-1 pb-0.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#456050] dark:text-[#b9c8be]">
        <span>Team · Player</span>
        <span className="text-center">Set</span>
        <span className="text-center">Gm</span>
        <span className="text-center">Pts</span>
      </div>

      {/* Player & Team Rows */}
      <div className="divide-y divide-[#0b3b24]/12 dark:divide-white/10">
        {rows.map(({ side, name, teamName, teamColor }) => {
          const isServing = score.server === side && !score.matchWinner;
          return (
            <div
              key={side}
              className="grid grid-cols-[1fr_32px_32px_44px] items-center px-3 py-1.5 gap-1.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-7 rounded-sm shrink-0"
                  style={{ backgroundColor: teamColor }}
                />
                <span
                  aria-label={isServing ? `${name} serving` : undefined}
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: isServing ? '#c9a227' : 'rgba(128,128,128,0.28)',
                  }}
                />
                <div className="min-w-0 leading-tight">
                  <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#4d6658] dark:text-[#a8beb0] truncate">
                    {teamName}
                  </div>
                  <div className="truncate text-[12.5px] font-semibold text-[#0e2418] dark:text-[#f8f8f3]">
                    {name}
                  </div>
                </div>
              </div>
              <span className="font-mono-tabular text-center text-[13px] font-semibold text-[#2a4536] dark:text-[#d9e2dc]">
                {score.sets[side]}
              </span>
              <span className="font-mono-tabular text-center text-[14px] font-bold text-[#9c7811] dark:text-[#c9a227]">
                {score.games[side]}
              </span>
              <span className="font-mono-tabular text-center text-[14px] font-bold py-0.5 rounded-sm bg-[#0b2619] text-[#f8f8f3] dark:bg-[#f8f8f3] dark:text-[#0b2619]">
                {formatPointLabel(score, side)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Completed Set History Row */}
      {score.setHistory.length > 0 && (
        <div className="flex items-center gap-3 px-3 py-1 text-[10.5px] font-mono-tabular bg-[#e7efe9] dark:bg-black/30 text-[#284234] dark:text-[#d9e2dc]">
          <span className="uppercase tracking-wider text-[9px] text-[#4c6758] dark:text-[#9fb3a6]">
            Prev
          </span>
          {score.setHistory.map((s, idx) => (
            <span key={idx}>
              {s.near}-{s.far}
              {s.tiebreak ? `(${Math.min(s.tiebreak.near, s.tiebreak.far)})` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
