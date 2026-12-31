import type { MatchSets, PlayerSide } from './constants';

export interface PlayerMatchStats {
  pointsWon: number;
  aces: number;
  doubleFaults: number;
  winners: number;
  unforcedErrors: number;
  firstServesIn: number;
  firstServeAttempts: number;
  breakPointsWon: number;
  breakPointsFaced: number;
}

export interface ScoreEventFlags {
  gameWonBy: PlayerSide | null;
  setWonBy: PlayerSide | null;
  matchWonBy: PlayerSide | null;
  isDeuce: boolean;
  isBreakPoint: boolean;
  isSetPoint: boolean;
  isMatchPoint: boolean;
  isTiebreakStart: boolean;
  swappedEnds: boolean;
}

export interface MatchScore {
  bestOfSets: MatchSets;
  setsToWin: number;
  sets: Record<PlayerSide, number>;
  games: Record<PlayerSide, number>;
  setHistory: Array<{ near: number; far: number; tiebreak?: { near: number; far: number } }>;
  points: Record<PlayerSide, number>; // Standard game: 0,1,2,3 (4+ only on advantage); Tiebreak: integer count
  isTiebreak: boolean;
  tiebreakTarget: number; // 7 normally, 10 for deciding-set Wimbledon tie-break
  tiebreakFirstServer: PlayerSide | null;
  server: PlayerSide;
  serveFaults: number; // 0 = first serve, 1 = second serve
  matchWinner: PlayerSide | null;
  stats: Record<PlayerSide, PlayerMatchStats>;
  lastCallText: string;
  sidesSwapped: boolean;
}

function emptyStats(): PlayerMatchStats {
  return {
    pointsWon: 0,
    aces: 0,
    doubleFaults: 0,
    winners: 0,
    unforcedErrors: 0,
    firstServesIn: 0,
    firstServeAttempts: 0,
    breakPointsWon: 0,
    breakPointsFaced: 0,
  };
}

export function createMatchScore(bestOfSets: MatchSets = 3, initialServer: PlayerSide = 'near'): MatchScore {
  return {
    bestOfSets,
    setsToWin: Math.ceil(bestOfSets / 2),
    sets: { near: 0, far: 0 },
    games: { near: 0, far: 0 },
    setHistory: [],
    points: { near: 0, far: 0 },
    isTiebreak: false,
    tiebreakTarget: 7,
    tiebreakFirstServer: null,
    server: initialServer,
    serveFaults: 0,
    matchWinner: null,
    stats: { near: emptyStats(), far: emptyStats() },
    lastCallText: 'Love all. Play!',
    sidesSwapped: false,
  };
}

export function oppositeSide(side: PlayerSide): PlayerSide {
  return side === 'near' ? 'far' : 'near';
}

/**
 * Determine whether the current point is played on the Deuce (right) or Ad (left) court.
 */
export function getServeSide(score: MatchScore): 'deuce' | 'ad' {
  const totalPoints = score.points.near + score.points.far;
  return totalPoints % 2 === 0 ? 'deuce' : 'ad';
}

/**
 * Display string for a player's current point score.
 */
export function formatPointLabel(score: MatchScore, side: PlayerSide): string {
  if (score.isTiebreak) {
    return String(score.points[side]);
  }
  const p = score.points[side];
  const o = score.points[oppositeSide(side)];
  if (p >= 3 && o >= 3) {
    if (p === o) return '40';
    return p > o ? 'AD' : '40';
  }
  const map = ['0', '15', '30', '40'];
  return map[Math.min(3, p)] ?? '0';
}

/**
 * Official Wimbledon umpire verbal announcement for the score.
 */
export function formatUmpireScoreCall(score: MatchScore, nearName: string, farName: string): string {
  if (score.matchWinner) {
    return `Game, Set, and Match, ${score.matchWinner === 'near' ? nearName : farName}.`;
  }
  if (score.isTiebreak) {
    const pN = score.points.near;
    const pF = score.points.far;
    if (pN === pF) return `${pN} all`;
    return pN > pF ? `${pN}-${pF}, ${nearName}` : `${pF}-${pN}, ${farName}`;
  }
  const s = score.server;
  const r = oppositeSide(s);
  const ps = score.points[s];
  const pr = score.points[r];
  if (ps >= 3 && pr >= 3) {
    if (ps === pr) return 'Deuce';
    return ps > pr
      ? `Advantage ${s === 'near' ? nearName : farName}`
      : `Advantage ${r === 'near' ? nearName : farName}`;
  }
  const words = ['Love', '15', '30', '40'];
  if (ps === pr) return `${words[ps]} all`;
  return `${words[ps]}-${words[pr]}`;
}

export function isBreakPointState(score: MatchScore): PlayerSide | null {
  if (score.isTiebreak || score.matchWinner) return null;
  const receiver = oppositeSide(score.server);
  const pr = score.points[receiver];
  const ps = score.points[score.server];
  if (pr >= 3 && pr - ps >= 1) return receiver;
  return null;
}

export function isSetPointState(score: MatchScore): PlayerSide | null {
  if (score.matchWinner) return null;
  for (const side of ['near', 'far'] as PlayerSide[]) {
    const opp = oppositeSide(side);
    if (score.isTiebreak) {
      if (score.points[side] >= score.tiebreakTarget - 1 && score.points[side] > score.points[opp]) {
        return side;
      }
    } else {
      const canWinGame = score.points[side] >= 3 && score.points[side] - score.points[opp] >= 1;
      const canWinSet = score.games[side] >= 5 && score.games[side] - score.games[opp] >= 1;
      if (canWinGame && canWinSet) return side;
    }
  }
  return null;
}

export function isMatchPointState(score: MatchScore): PlayerSide | null {
  const sp = isSetPointState(score);
  if (!sp) return null;
  if (score.sets[sp] + 1 >= score.setsToWin) return sp;
  return null;
}

/**
 * Compute who should serve next point inside a tie-break.
 * Official ITF rule: first point served by firstServer, then 2 points each alternating.
 */
function getTiebreakServer(firstServer: PlayerSide, totalPointsPlayed: number): PlayerSide {
  if (totalPointsPlayed === 0) return firstServer;
  const block = Math.floor((totalPointsPlayed + 1) / 2);
  return block % 2 === 1 ? oppositeSide(firstServer) : firstServer;
}

/**
 * Award a point to `winner` and return a new immutable MatchScore + transition flags.
 */
export function awardPoint(
  current: MatchScore,
  winner: PlayerSide,
  options?: {
    isAce?: boolean;
    isDoubleFault?: boolean;
    isWinner?: boolean;
    isUnforcedError?: boolean;
    nearName?: string;
    farName?: string;
  }
): { score: MatchScore; events: ScoreEventFlags } {
  const score: MatchScore = {
    ...current,
    sets: { ...current.sets },
    games: { ...current.games },
    setHistory: [...current.setHistory],
    points: { ...current.points },
    stats: {
      near: { ...current.stats.near },
      far: { ...current.stats.far },
    },
  };

  const events: ScoreEventFlags = {
    gameWonBy: null,
    setWonBy: null,
    matchWonBy: null,
    isDeuce: false,
    isBreakPoint: false,
    isSetPoint: false,
    isMatchPoint: false,
    isTiebreakStart: false,
    swappedEnds: false,
  };

  if (score.matchWinner) return { score, events };

  const loser = oppositeSide(winner);
  const bpBefore = isBreakPointState(score);
  if (bpBefore) {
    score.stats[score.server].breakPointsFaced += 1;
    if (winner === bpBefore) {
      score.stats[winner].breakPointsWon += 1;
    }
  }

  score.stats[winner].pointsWon += 1;
  if (options?.isAce) score.stats[winner].aces += 1;
  if (options?.isDoubleFault) score.stats[loser].doubleFaults += 1;
  if (options?.isWinner) score.stats[winner].winners += 1;
  if (options?.isUnforcedError) score.stats[loser].unforcedErrors += 1;

  score.serveFaults = 0;
  score.points[winner] += 1;

  if (score.isTiebreak) {
    const pW = score.points[winner];
    const pL = score.points[loser];
    const totalTbPoints = pW + pL;

    if (pW >= score.tiebreakTarget && pW - pL >= 2) {
      // Won tiebreak -> won set!
      score.games[winner] += 1;
      events.gameWonBy = winner;
      events.setWonBy = winner;
      score.setHistory.push({
        near: score.games.near,
        far: score.games.far,
        tiebreak: { near: score.points.near, far: score.points.far },
      });
      score.sets[winner] += 1;
      const nextServer = score.tiebreakFirstServer ? oppositeSide(score.tiebreakFirstServer) : oppositeSide(score.server);
      score.games = { near: 0, far: 0 };
      score.points = { near: 0, far: 0 };
      score.isTiebreak = false;
      score.tiebreakFirstServer = null;
      score.server = nextServer;
      score.sidesSwapped = !score.sidesSwapped;
      events.swappedEnds = true;

      if (score.sets[winner] >= score.setsToWin) {
        score.matchWinner = winner;
        events.matchWonBy = winner;
      }
    } else {
      // Tiebreak continues: rotate server correctly & swap ends every 6 points
      if (score.tiebreakFirstServer) {
        score.server = getTiebreakServer(score.tiebreakFirstServer, totalTbPoints);
      }
      if (totalTbPoints > 0 && totalTbPoints % 6 === 0) {
        score.sidesSwapped = !score.sidesSwapped;
        events.swappedEnds = true;
      }
    }
  } else {
    const pW = score.points[winner];
    const pL = score.points[loser];

    if (pW >= 4 && pW - pL >= 2) {
      // Game won!
      events.gameWonBy = winner;
      score.games[winner] += 1;
      score.points = { near: 0, far: 0 };
      score.server = oppositeSide(score.server);

      const totalGames = score.games.near + score.games.far;
      if (totalGames % 2 === 1) {
        score.sidesSwapped = !score.sidesSwapped;
        events.swappedEnds = true;
      }

      const gW = score.games[winner];
      const gL = score.games[loser];

      // Check standard set win (6-x with 2-game lead, or 7-5)
      if ((gW >= 6 && gW - gL >= 2) || gW === 7) {
        events.setWonBy = winner;
        score.setHistory.push({ near: score.games.near, far: score.games.far });
        score.sets[winner] += 1;
        score.games = { near: 0, far: 0 };
        if (score.sets[winner] >= score.setsToWin) {
          score.matchWinner = winner;
          events.matchWonBy = winner;
        }
      } else if (gW === 6 && gL === 6) {
        // Wimbledon tie-break at 6-6 (10-point match tie-break in final deciding set!)
        const isDecidingSet =
          score.bestOfSets > 1 &&
          score.sets.near === score.setsToWin - 1 &&
          score.sets.far === score.setsToWin - 1;
        score.isTiebreak = true;
        score.tiebreakTarget = isDecidingSet ? 10 : 7;
        score.tiebreakFirstServer = score.server;
        events.isTiebreakStart = true;
      }
    } else if (pW >= 3 && pL >= 3 && pW === pL) {
      events.isDeuce = true;
    }
  }

  events.isBreakPoint = Boolean(isBreakPointState(score));
  events.isSetPoint = Boolean(isSetPointState(score));
  events.isMatchPoint = Boolean(isMatchPointState(score));

  const nearName = options?.nearName ?? 'Player 1';
  const farName = options?.farName ?? 'AI Opponent';
  score.lastCallText = formatUmpireScoreCall(score, nearName, farName);

  return { score, events };
}

/**
 * Record a serve fault. Returns true if it caused a double fault.
 */
export function recordServeFault(current: MatchScore): {
  score: MatchScore;
  isDoubleFault: boolean;
} {
  if (current.serveFaults === 0) {
    return {
      score: {
        ...current,
        serveFaults: 1,
        stats: {
          ...current.stats,
          [current.server]: {
            ...current.stats[current.server],
            firstServeAttempts: current.stats[current.server].firstServeAttempts + 1,
          },
        },
        lastCallText: 'Fault. Second serve.',
      },
      isDoubleFault: false,
    };
  }
  return {
    score: current,
    isDoubleFault: true,
  };
}
