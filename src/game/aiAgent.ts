import {
  COURT,
  PLAYER,
  type DifficultyLevel,
  type PlayerSide,
  type ShotType,
  type TeamTactic,
  type Vec3,
} from './constants';
import { getServiceBoxTarget, predictBounce, type BallState } from './physics';

export interface TacticalWeights {
  crossCourtTopspin: number;
  downTheLineFlat: number;
  lowGrassSlice: number;
  dropShot: number;
  defensiveLob: number;
}

export interface AgentMemory {
  weights: TacticalWeights;
  humanTendencyLeft: number; // -1 (left) to +1 (right)
  samples: number;
  lastChosenShot: keyof TacticalWeights | null;
}

export interface DifficultyProfile {
  moveSpeed: number;
  reactionDelay: number; // seconds before AI reacts to opponent strike
  aimError: number; // meters spread
  netAggression: number; // 0-1
  winnerPower: number;
}

export const DIFFICULTY_PROFILES: Record<DifficultyLevel, DifficultyProfile> = {
  club: {
    moveSpeed: 4.85,
    reactionDelay: 0.24,
    aimError: 0.85,
    netAggression: 0.15,
    winnerPower: 0.88,
  },
  tour: {
    moveSpeed: 5.95,
    reactionDelay: 0.14,
    aimError: 0.45,
    netAggression: 0.35,
    winnerPower: 0.96,
  },
  champion: {
    moveSpeed: 6.75,
    reactionDelay: 0.08,
    aimError: 0.22,
    netAggression: 0.52,
    winnerPower: 1.04,
  },
};

export interface TacticProfile {
  label: string;
  shortLabel: string;
  homeZOffset: number; // relative to baseline (negative = closer to net)
  powerMult: number;
  weightBoosts: Partial<TacticalWeights>;
}

export const TACTIC_PROFILES: Record<TeamTactic, TacticProfile> = {
  balanced: {
    label: 'Balanced',
    shortLabel: 'Balanced',
    homeZOffset: -0.55,
    powerMult: 1.0,
    weightBoosts: {},
  },
  serve_volley: {
    label: 'Serve & Volley',
    shortLabel: 'Net Rush',
    homeZOffset: -5.4,
    powerMult: 0.98,
    weightBoosts: { lowGrassSlice: 0.85, dropShot: 0.65, crossCourtTopspin: -0.25 },
  },
  baseline: {
    label: 'Baseline Grinder',
    shortLabel: 'Baseline',
    homeZOffset: 0.65,
    powerMult: 0.94,
    weightBoosts: { crossCourtTopspin: 0.9, defensiveLob: 0.65, dropShot: -0.3 },
  },
  aggressive: {
    label: 'All-Out Attack',
    shortLabel: 'Attack',
    homeZOffset: -1.65,
    powerMult: 1.09,
    weightBoosts: { downTheLineFlat: 1.15, dropShot: 0.35, defensiveLob: -0.3 },
  },
};

export function createAgentMemory(): AgentMemory {
  return {
    weights: {
      crossCourtTopspin: 1.0,
      downTheLineFlat: 0.95,
      lowGrassSlice: 0.85,
      dropShot: 0.55,
      defensiveLob: 0.45,
    },
    humanTendencyLeft: 0,
    samples: 0,
    lastChosenShot: null,
  };
}

/**
 * Online contextual learning update: rewards shots that win points and penalizes shots that lose points,
 * while tracking opponent's directional tendency.
 */
export function updateAgentMemory(
  memory: AgentMemory,
  agentWonPoint: boolean,
  opponentHitX?: number
): AgentMemory {
  const next: AgentMemory = {
    weights: { ...memory.weights },
    humanTendencyLeft: memory.humanTendencyLeft,
    samples: memory.samples,
    lastChosenShot: memory.lastChosenShot,
  };

  if (next.lastChosenShot) {
    const lr = 0.09;
    const delta = agentWonPoint ? lr : -lr * 0.65;
    next.weights[next.lastChosenShot] = Math.max(
      0.25,
      Math.min(1.9, next.weights[next.lastChosenShot] + delta)
    );
  }

  if (typeof opponentHitX === 'number') {
    const normalized = Math.max(-1, Math.min(1, opponentHitX / COURT.halfSinglesWidth));
    next.samples += 1;
    const alpha = Math.min(0.25, 1 / Math.max(2, next.samples));
    next.humanTendencyLeft = next.humanTendencyLeft * (1 - alpha) + normalized * alpha;
  }

  return next;
}

/**
 * Compute optimal court position for the AI player (handles both defense, rally recovery, and net approach).
 */
export function computeAgentMoveTarget(
  ball: BallState,
  agentSide: PlayerSide,
  opponentPos: Vec3,
  difficulty: DifficultyLevel,
  memory: AgentMemory,
  tactic: TeamTactic = 'balanced'
): { x: number; z: number } {
  const profile = DIFFICULTY_PROFILES[difficulty];
  const tacticProfile = TACTIC_PROFILES[tactic];
  const sideSign = agentSide === 'far' ? -1 : 1;
  const homeDist = Math.max(2.6, Math.min(PLAYER.boundZMax - 0.8, COURT.halfLength + tacticProfile.homeZOffset));
  const homeZ = sideSign * homeDist;

  // When ball is heading away from AI or inactive, recover toward center shaded by opponent's tendency
  const ballHeadingToAgent =
    ball.active &&
    ((agentSide === 'far' && ball.vel.z < -0.5) || (agentSide === 'near' && ball.vel.z > 0.5));

  if (!ballHeadingToAgent) {
    // Anticipate opponent cross-court angle + learned tendency
    const shadeX = -opponentPos.x * 0.24 - memory.humanTendencyLeft * 0.65;
    const targetX = Math.max(-2.6, Math.min(2.6, shadeX));
    return { x: targetX, z: homeZ };
  }

  // Ball is heading toward AI: predict exact bounce location
  const bounce = predictBounce(ball);
  if (!bounce) {
    return { x: 0, z: homeZ };
  }

  // Intercept slightly behind the bounce point at optimal strike height
  const backOffset = Math.min(1.6, Math.max(0.55, Math.abs(ball.vel.z) * 0.055));
  let targetZ = bounce.pos.z + sideSign * backOffset;
  let targetX = bounce.pos.x;

  // Keep AI inside legal playable bounds
  targetX = Math.max(-PLAYER.boundX, Math.min(PLAYER.boundX, targetX));
  if (agentSide === 'far') {
    targetZ = Math.max(-PLAYER.boundZMax, Math.min(-1.05, targetZ));
  } else {
    targetZ = Math.max(1.05, Math.min(PLAYER.boundZMax, targetZ));
  }

  // Slight hesitation/imperfection on lower difficulties
  if (profile.netAggression < 0.25 && Math.abs(targetZ) < 5.0) {
    targetZ = sideSign * 6.0;
  }

  return { x: targetX, z: targetZ };
}

export interface AgentShotDecision {
  shotType: ShotType;
  target: Vec3;
  power: number;
  sideSpin: number;
  policyKey: keyof TacticalWeights;
}

/**
 * Multi-policy tactical shot selector: picks between Cross-court Topspin, Down-the-line Flat Winner,
 * Low Grass Slice, Drop Shot, and Defensive Lob using court geometry + contextual learned weights.
 */
export function chooseAgentShot(
  agentPos: Vec3,
  opponentPos: Vec3,
  agentSide: PlayerSide,
  difficulty: DifficultyLevel,
  memory: AgentMemory,
  rng: () => number = Math.random,
  tactic: TeamTactic = 'balanced',
  forcedShot?: ShotType | null
): AgentShotDecision {
  const profile = DIFFICULTY_PROFILES[difficulty];
  const tacticProfile = TACTIC_PROFILES[tactic];
  const oppHalfSign = agentSide === 'far' ? 1 : -1;
  const oppDistFromNet = Math.abs(opponentPos.z);
  const agentDistFromNet = Math.abs(agentPos.z);

  // Opposite X side from where the opponent stands (open court!)
  const openSideSign = opponentPos.x >= 0 ? -1 : 1;
  const crossCourtSign = agentPos.x >= 0 ? -1 : 1;

  // Utility scoring for each tactical policy
  const scores: Record<keyof TacticalWeights, number> = {
    crossCourtTopspin:
      1.1 * memory.weights.crossCourtTopspin + (tacticProfile.weightBoosts.crossCourtTopspin ?? 0),
    downTheLineFlat:
      0.95 * memory.weights.downTheLineFlat + (tacticProfile.weightBoosts.downTheLineFlat ?? 0),
    lowGrassSlice:
      0.85 * memory.weights.lowGrassSlice + (tacticProfile.weightBoosts.lowGrassSlice ?? 0),
    dropShot:
      (oppDistFromNet > 10.6 && agentDistFromNet < 8.5 ? 1.4 : 0.25) * memory.weights.dropShot +
      (tacticProfile.weightBoosts.dropShot ?? 0),
    defensiveLob:
      (oppDistFromNet < 5.2 ? 1.9 : 0.2) * memory.weights.defensiveLob +
      (tacticProfile.weightBoosts.defensiveLob ?? 0),
  };

  if (Math.abs(opponentPos.x) > 1.8) {
    scores.downTheLineFlat += 0.55;
    scores.crossCourtTopspin += 0.3;
  }
  if (agentDistFromNet > COURT.halfLength - 0.5) {
    scores.lowGrassSlice += 0.4;
    scores.defensiveLob += 0.35;
  }

  // Pick policy explicitly if coach called a shot, else weighted random
  let chosen: keyof TacticalWeights = 'crossCourtTopspin';
  if (forcedShot === 'topspin') {
    chosen = 'crossCourtTopspin';
  } else if (forcedShot === 'flat') {
    chosen = 'downTheLineFlat';
  } else if (forcedShot === 'slice') {
    chosen = 'lowGrassSlice';
  } else if (forcedShot === 'drop') {
    chosen = 'dropShot';
  } else if (forcedShot === 'lob') {
    chosen = 'defensiveLob';
  } else {
    const entries = Object.entries(scores) as Array<[keyof TacticalWeights, number]>;
    const powered = entries.map(([k, v]) => [k, Math.pow(Math.max(0.05, v), 1.8)] as const);
    const total = powered.reduce((sum, [, v]) => sum + v, 0);
    let pick = rng() * total;
    for (const [k, v] of powered) {
      pick -= v;
      if (pick <= 0) {
        chosen = k;
        break;
      }
    }
  }

  const jitter = () => (rng() - 0.5) * 2 * profile.aimError;
  let shotType: ShotType = 'topspin';
  let tx = 0;
  let tz = oppHalfSign * 9.5;
  let power = profile.winnerPower;
  let sideSpin = 0;

  switch (chosen) {
    case 'crossCourtTopspin':
      shotType = 'topspin';
      tx = crossCourtSign * (2.6 + rng() * 0.9) + jitter() * 0.5;
      tz = oppHalfSign * (8.4 + rng() * 2.1) + jitter() * 0.6;
      power = profile.winnerPower * (0.94 + rng() * 0.12);
      sideSpin = crossCourtSign * 0.35;
      break;
    case 'downTheLineFlat':
      shotType = 'flat';
      tx = openSideSign * (2.9 + rng() * 0.7) + jitter() * 0.55;
      tz = oppHalfSign * (9.2 + rng() * 1.6) + jitter() * 0.6;
      power = profile.winnerPower * (0.98 + rng() * 0.1);
      break;
    case 'lowGrassSlice':
      shotType = 'slice';
      tx = openSideSign * (1.8 + rng() * 1.4) + jitter() * 0.45;
      tz = oppHalfSign * (7.2 + rng() * 2.4) + jitter() * 0.5;
      power = profile.winnerPower * 0.92;
      sideSpin = -openSideSign * 0.45;
      break;
    case 'dropShot':
      shotType = 'drop';
      tx = openSideSign * (1.6 + rng() * 1.5) + jitter() * 0.35;
      tz = oppHalfSign * (2.8 + rng() * 1.3);
      power = 0.95;
      break;
    case 'defensiveLob':
      shotType = 'lob';
      tx = openSideSign * (1.1 + rng() * 1.6) + jitter() * 0.4;
      tz = oppHalfSign * (9.8 + rng() * 1.2);
      power = 1.0;
      break;
  }

  power *= tacticProfile.powerMult;

  // Clamp mostly inside singles court (with rare realistic unforced error on lower difficulties)
  const allowMargin = difficulty === 'club' ? 0.38 : difficulty === 'tour' ? 0.16 : -0.15;
  tx = Math.max(-(COURT.halfSinglesWidth + allowMargin), Math.min(COURT.halfSinglesWidth + allowMargin, tx));
  tz = oppHalfSign * Math.max(2.2, Math.min(COURT.halfLength + allowMargin, Math.abs(tz)));

  return {
    shotType,
    target: { x: tx, y: 0, z: tz },
    power,
    sideSpin,
    policyKey: chosen,
  };
}

/**
 * Choose a strategic serve aim (T-serve, body, or wide) with subtle slice/kick spin.
 */
export function chooseAgentServe(
  server: PlayerSide,
  serveSide: 'deuce' | 'ad',
  difficulty: DifficultyLevel,
  isSecondServe: boolean,
  rng: () => number = Math.random,
  tactic: TeamTactic = 'balanced'
): { target: Vec3; power: number; sideSpin: number } {
  const profile = DIFFICULTY_PROFILES[difficulty];
  const tacticProfile = TACTIC_PROFILES[tactic];
  const patternRoll = rng();
  // T-serve (-0.75), body (0), wide (+0.78)
  const aimOffset =
    tactic === 'serve_volley'
      ? patternRoll < 0.55
        ? 0.75
        : -0.72
      : patternRoll < 0.38
        ? -0.72
        : patternRoll < 0.65
          ? 0.0
          : 0.72;
  const target = getServiceBoxTarget(server, serveSide, aimOffset);
  const spread = isSecondServe ? profile.aimError * 0.35 : profile.aimError * 0.55;
  target.x += (rng() - 0.5) * spread;
  target.z += (rng() - 0.5) * spread * 0.8;

  const power =
    (isSecondServe ? profile.winnerPower * 0.83 : profile.winnerPower * (0.98 + rng() * 0.12)) *
    tacticProfile.powerMult;

  return {
    target,
    power,
    sideSpin: aimOffset > 0 ? 0.55 : -0.35,
  };
}
