import { BALL, COURT, type PlayerSide, type ShotType, type Vec3 } from './constants';

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3; // rad/s (spin.x > 0 => topspin moving toward -Z; sign adjusted by shot direction)
  bouncesInCourt: number;
  lastHitter: PlayerSide | null;
  lastShotType: ShotType | null;
  touchedNetThisFlight: boolean;
  isServe: boolean;
  serveTargetSide: 'deuce' | 'ad';
  active: boolean;
  lastBouncePos: Vec3 | null;
}

export interface StepEvent {
  bounced: boolean;
  bouncePos: Vec3 | null;
  hitNet: boolean;
  netCordClip: boolean;
  outOfBounds: boolean;
}

export function createInitialBallState(): BallState {
  return {
    pos: { x: 1.5, y: 1.0, z: COURT.halfLength - 0.5 },
    vel: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    bouncesInCourt: 0,
    lastHitter: null,
    lastShotType: null,
    touchedNetThisFlight: false,
    isServe: false,
    serveTargetSide: 'deuce',
    active: false,
    lastBouncePos: null,
  };
}

/**
 * Official ITF catenary net height at lateral coordinate x.
 * Center (x=0): 0.914 m; Posts (|x|=6.399 m): 1.07 m.
 */
export function getNetHeightAtX(x: number): number {
  const ratio = Math.min(1, Math.abs(x) / COURT.netPostX);
  // Subtle parabolic sag matching tensioned steel cable + center strap
  return COURT.netHeightCenter + (COURT.netHeightPost - COURT.netHeightCenter) * (ratio * ratio);
}

/**
 * Cross-sectional area of standard tennis ball.
 */
const BALL_AREA = Math.PI * BALL.radius * BALL.radius;
const DRAG_FACTOR = (0.5 * BALL.airDensity * BALL.dragCoeff * BALL_AREA) / BALL.mass;
const MAGNUS_FACTOR = (0.5 * BALL.airDensity * BALL.magnusCoeff * BALL_AREA * BALL.radius) / BALL.mass;

/**
 * Advance tennis ball physics by dt seconds (small fixed substeps recommended).
 * Models gravity, quadratic air drag, 3D Magnus spin force, catenary net collision,
 * and Wimbledon perennial ryegrass bounce restitution & skid.
 */
export function stepBallPhysics(ball: BallState, dt: number): StepEvent {
  const event: StepEvent = {
    bounced: false,
    bouncePos: null,
    hitNet: false,
    netCordClip: false,
    outOfBounds: false,
  };

  if (!ball.active || dt <= 0) {
    return event;
  }

  const prevX = ball.pos.x;
  const prevY = ball.pos.y;
  const prevZ = ball.pos.z;

  // Aerodynamic forces
  const vx = ball.vel.x;
  const vy = ball.vel.y;
  const vz = ball.vel.z;
  const speed = Math.hypot(vx, vy, vz);

  let ax = 0;
  let ay = -BALL.gravity;
  let az = 0;

  if (speed > 0.001) {
    // Quadratic drag opposing velocity
    const drag = DRAG_FACTOR * speed;
    ax -= drag * vx;
    ay -= drag * vy;
    az -= drag * vz;

    // Magnus acceleration: proportional to (spin x velocity)
    // With spin.x positive for forward roll toward +Z, spin.x negative for forward topspin toward -Z:
    // (spin x vel) gives downward force for topspin, upward lift for backspin/slice,
    // and lateral curve for sidespin (spin.y).
    ax += MAGNUS_FACTOR * (ball.spin.y * vz - ball.spin.z * vy);
    ay += MAGNUS_FACTOR * (ball.spin.z * vx - ball.spin.x * vz);
    az += MAGNUS_FACTOR * (ball.spin.x * vy - ball.spin.y * vx);
  }

  // Semi-implicit Euler integration
  ball.vel.x += ax * dt;
  ball.vel.y += ay * dt;
  ball.vel.z += az * dt;

  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  ball.pos.z += ball.vel.z * dt;

  // Net crossing check (swept across z = 0)
  if ((prevZ > 0 && ball.pos.z <= 0) || (prevZ < 0 && ball.pos.z >= 0)) {
    const t = Math.abs(prevZ) / Math.max(0.0001, Math.abs(ball.pos.z - prevZ));
    const crossX = prevX + (ball.pos.x - prevX) * t;
    const crossY = prevY + (ball.pos.y - prevY) * t;

    if (Math.abs(crossX) <= COURT.netPostX) {
      const netH = getNetHeightAtX(crossX);
      const bottomEdge = crossY - BALL.radius;

      if (bottomEdge < netH) {
        event.hitNet = true;
        ball.touchedNetThisFlight = true;

        // Top tape graze zone (cord clip): ball can trickle over!
        if (crossY >= netH - 0.055 && Math.abs(ball.vel.z) > 3.5) {
          event.netCordClip = true;
          ball.pos.z = prevZ > 0 ? -0.06 : 0.06;
          ball.pos.y = netH + BALL.radius + 0.025;
          ball.vel.z *= 0.56;
          ball.vel.x *= 0.85;
          ball.vel.y = Math.max(1.85, ball.vel.y * 0.35 + 2.3);
          ball.spin.x *= 0.5;
        } else {
          // Dead net hit: rebound backward and drop to grass
          ball.pos.z = prevZ > 0 ? 0.08 : -0.08;
          ball.pos.y = Math.max(BALL.radius, crossY);
          ball.vel.z = -ball.vel.z * 0.14;
          ball.vel.x *= 0.25;
          ball.vel.y = Math.min(0.4, ball.vel.y * 0.2);
          ball.spin.x *= 0.2;
          ball.spin.y *= 0.2;
          ball.spin.z *= 0.2;
        }
      }
    }
  }

  // Grass court bounce check
  if (ball.pos.y <= BALL.radius && ball.vel.y < 0) {
    // Interpolate exact impact point
    const denom = Math.max(0.0001, prevY - ball.pos.y);
    const t = Math.max(0, Math.min(1, (prevY - BALL.radius) / denom));
    const bx = prevX + (ball.pos.x - prevX) * t;
    const bz = prevZ + (ball.pos.z - prevZ) * t;

    ball.pos.x = bx;
    ball.pos.y = BALL.radius;
    ball.pos.z = bz;

    const incomingVy = -ball.vel.y;
    const speedFactor = Math.min(0.09, Math.abs(ball.vel.z) * 0.0022);

    // Topspin kicks slightly higher/faster forward; backspin (slice) stays low and skids
    const travelSign = ball.vel.z >= 0 ? 1 : -1;
    // Forward topspin corresponds to spin.x * travelSign > 0
    const topspinAmount = ball.spin.x * travelSign;
    const restMod = Math.max(0.52, Math.min(0.84, BALL.grassRestitution - speedFactor + topspinAmount * 0.00045));

    ball.vel.y = incomingVy * restMod;
    // Grass friction slows ball slightly less than clay -> skids fast
    const horizontalRetain = 1 - (1 - BALL.grassFriction) * 0.42;
    ball.vel.x *= horizontalRetain;
    ball.vel.z *= horizontalRetain;

    // Spin-to-velocity kick along travel axis
    ball.vel.z += ball.spin.x * BALL.radius * BALL.spinTransfer * 0.55;
    ball.vel.x -= ball.spin.z * BALL.radius * 0.18;

    // Damp spin after bounce
    ball.spin.x *= 0.62;
    ball.spin.y *= 0.55;
    ball.spin.z *= 0.6;

    ball.bouncesInCourt += 1;
    ball.lastBouncePos = { x: bx, y: 0, z: bz };
    event.bounced = true;
    event.bouncePos = { x: bx, y: 0, z: bz };

    if (Math.abs(ball.vel.y) < 0.35 && ball.bouncesInCourt >= 2) {
      ball.vel.y = 0;
    }
  }

  // Far backstop / stadium perimeter check
  const maxZ = COURT.halfLength + COURT.runoffBack + 2.5;
  const maxX = COURT.halfDoublesWidth + COURT.runoffSide + 2.5;
  if (Math.abs(ball.pos.z) > maxZ || Math.abs(ball.pos.x) > maxX) {
    event.outOfBounds = true;
  }

  return event;
}

/**
 * Hawk-Eye accurate singles court line call.
 * Ball counts as IN if any part of its contact footprint touches the chalk line.
 */
export function isInSinglesCourt(pos: Vec3, targetHalf: PlayerSide): boolean {
  const halfW = COURT.halfSinglesWidth + BALL.radius + 0.015;
  const halfL = COURT.halfLength + BALL.radius + 0.015;

  if (Math.abs(pos.x) > halfW) return false;
  if (targetHalf === 'far') {
    return pos.z <= 0 && pos.z >= -halfL;
  }
  return pos.z >= 0 && pos.z <= halfL;
}

/**
 * Hawk-Eye accurate doubles court line call (uses outer 10.97 m doubles sidelines).
 */
export function isInDoublesCourt(pos: Vec3, targetHalf: PlayerSide): boolean {
  const halfW = COURT.halfDoublesWidth + BALL.radius + 0.015;
  const halfL = COURT.halfLength + BALL.radius + 0.015;

  if (Math.abs(pos.x) > halfW) return false;
  if (targetHalf === 'far') {
    return pos.z <= 0 && pos.z >= -halfL;
  }
  return pos.z >= 0 && pos.z <= halfL;
}

/**
 * Official service box check (includes ball footprint touching service/center/sidelines).
 */
export function isInServiceBox(
  pos: Vec3,
  targetHalf: PlayerSide,
  serveSide: 'deuce' | 'ad'
): boolean {
  const tol = BALL.radius + 0.015;
  const maxZ = COURT.serviceLineDist + tol;
  const maxX = COURT.halfSinglesWidth + tol;

  if (targetHalf === 'far') {
    if (pos.z > 0.02 || pos.z < -maxZ) return false;
    // Looking toward -Z (far court): near player's deuce serve goes to far left (x <= 0), ad to far right (x >= 0)
    if (serveSide === 'deuce') {
      return pos.x <= tol && pos.x >= -maxX;
    }
    return pos.x >= -tol && pos.x <= maxX;
  }

  // Target is near court (+Z): far player's deuce serve goes to near right (x >= 0), ad to near left (x <= 0)
  if (pos.z < -0.02 || pos.z > maxZ) return false;
  if (serveSide === 'deuce') {
    return pos.x >= -tol && pos.x <= maxX;
  }
  return pos.x <= tol && pos.x >= -maxX;
}

/**
 * Get the canonical landing zone sign & center coordinates for a serve.
 */
export function getServiceBoxTarget(
  server: PlayerSide,
  serveSide: 'deuce' | 'ad',
  aimOffset = 0 // -1 (T) to +1 (Wide)
): Vec3 {
  const targetHalf: PlayerSide = server === 'near' ? 'far' : 'near';
  const zTarget = targetHalf === 'far' ? -4.85 : 4.85;
  const xBase =
    server === 'near'
      ? serveSide === 'deuce'
        ? -2.05
        : 2.05
      : serveSide === 'deuce'
        ? 2.05
        : -2.05;
  const sideSign = xBase >= 0 ? 1 : -1;
  const xClamped = Math.max(
    -COURT.halfSinglesWidth + 0.45,
    Math.min(COURT.halfSinglesWidth - 0.45, xBase + sideSign * aimOffset * 1.45)
  );
  return { x: xClamped, y: 0, z: zTarget };
}

/**
 * Return the standing X coordinate for server and receiver on deuce/ad court.
 */
export function getServePositions(server: PlayerSide, serveSide: 'deuce' | 'ad') {
  const nearServerX = serveSide === 'deuce' ? 1.35 : -1.35;
  const farServerX = serveSide === 'deuce' ? -1.35 : 1.35;
  const serverX = server === 'near' ? nearServerX : farServerX;
  const receiverX = server === 'near' ? -nearServerX * 1.85 : -farServerX * 1.85;
  return {
    serverPos: {
      x: serverX,
      z: server === 'near' ? COURT.halfLength + 0.15 : -(COURT.halfLength + 0.15),
    },
    receiverPos: {
      x: receiverX,
      z: server === 'near' ? -(COURT.halfLength - 0.2) : COURT.halfLength - 0.2,
    },
  };
}

/**
 * Get physical spin profile for each shot type, oriented by travel direction.
 * travelSign = -1 when hitting from near (+Z) toward far (-Z), +1 opposite.
 */
export function getSpinForShot(shotType: ShotType, travelSign: 1 | -1, sideSpin = 0): Vec3 {
  switch (shotType) {
    case 'topspin':
      // Forward roll pushes ball downward via Magnus effect
      return { x: 115 * travelSign, y: sideSpin * 35, z: 0 };
    case 'slice':
      // Backspin makes ball float & skid very low on Wimbledon grass
      return { x: -85 * travelSign, y: sideSpin * 45, z: 0 };
    case 'flat':
      return { x: 22 * travelSign, y: sideSpin * 12, z: 0 };
    case 'lob':
      return { x: 65 * travelSign, y: 0, z: 0 };
    case 'drop':
      return { x: -95 * travelSign, y: 0, z: 0 };
    case 'serve':
      return { x: 78 * travelSign, y: sideSpin * 62, z: 0 };
  }
}

/**
 * Ballistic shot solver: calculates initial launch velocity from startPos to land accurately
 * at targetPos in roughly flightTime seconds, compensating for drag and Magnus spin.
 */
export function solveShotVelocity(
  startPos: Vec3,
  targetPos: Vec3,
  shotType: ShotType,
  powerMultiplier = 1.0,
  sideSpin = 0
): { vel: Vec3; spin: Vec3; flightTime: number } {
  const dz = targetPos.z - startPos.z;
  const dx = targetPos.x - startPos.x;
  const dist = Math.hypot(dx, dz);
  const travelSign: 1 | -1 = dz >= 0 ? 1 : -1;
  const spin = getSpinForShot(shotType, travelSign, sideSpin);

  // Desired flight times calibrated for realistic rally speed & net clearance
  let baseSpeed = 24;
  switch (shotType) {
    case 'serve':
      baseSpeed = 38 * powerMultiplier;
      break;
    case 'flat':
      baseSpeed = 29 * powerMultiplier;
      break;
    case 'topspin':
      baseSpeed = 24 * powerMultiplier;
      break;
    case 'slice':
      baseSpeed = 19 * powerMultiplier;
      break;
    case 'lob':
      baseSpeed = 11.5 * powerMultiplier;
      break;
    case 'drop':
      baseSpeed = 11.2 * powerMultiplier;
      break;
  }

  let flightTime = Math.max(0.32, Math.min(2.15, dist / Math.max(6, baseSpeed)));
  if (shotType === 'lob') flightTime = Math.max(1.35, Math.min(2.2, flightTime));
  if (shotType === 'drop') flightTime = Math.max(0.85, Math.min(1.25, flightTime));

  // Initial ballistic guess
  let vx = dx / flightTime;
  let vz = dz / flightTime;
  let vy = (targetPos.y - startPos.y + 0.5 * BALL.gravity * flightTime * flightTime) / flightTime;

  // 4-step shooting refinement simulating actual drag & Magnus physics so shots hit target accurately!
  for (let iter = 0; iter < 5; iter++) {
    const sim: BallState = {
      pos: { ...startPos },
      vel: { x: vx, y: vy, z: vz },
      spin: { ...spin },
      bouncesInCourt: 0,
      lastHitter: null,
      lastShotType: shotType,
      touchedNetThisFlight: false,
      isServe: shotType === 'serve',
      serveTargetSide: 'deuce',
      active: true,
      lastBouncePos: null,
    };

    const subDt = 0.015;
    let t = 0;
    let bounced = false;
    while (t < 3.0 && !bounced) {
      const ev = stepBallPhysics(sim, subDt);
      t += subDt;
      if (ev.bounced) {
        bounced = true;
      }
      if (ev.hitNet && !ev.netCordClip) {
        // Lift slightly to clear net tape
        vy += 0.9;
        break;
      }
    }

    if (bounced && sim.lastBouncePos) {
      const errX = targetPos.x - sim.lastBouncePos.x;
      const errZ = targetPos.z - sim.lastBouncePos.z;
      vx += (errX / Math.max(0.35, t)) * 0.72;
      vz += (errZ / Math.max(0.35, t)) * 0.72;
      // Nudge vertical arc based on landing distance error for clean net clearance
      const forwardSign = travelSign;
      if (Math.abs(errZ) > 0.15) {
        vy += (errZ * forwardSign) * 0.16;
      }
      // Guarantee comfortable net clearance for non-serves
      if (shotType !== 'serve' && shotType !== 'drop') {
        const netTime = Math.abs(startPos.z) / Math.max(4, Math.abs(vz));
        const yAtNet = startPos.y + vy * netTime - 0.5 * BALL.gravity * netTime * netTime;
        const neededNet = getNetHeightAtX(startPos.x + vx * netTime) + (shotType === 'topspin' ? 0.55 : shotType === 'flat' ? 0.28 : 0.42);
        if (yAtNet < neededNet) {
          vy += (neededNet - yAtNet) / Math.max(0.25, netTime);
        }
      }
    }
  }

  return { vel: { x: vx, y: vy, z: vz }, spin, flightTime };
}

/**
 * Predict where and when the active ball will next bounce on the grass.
 */
export function predictBounce(ball: BallState): { pos: Vec3; time: number } | null {
  if (!ball.active) return null;

  const sim: BallState = {
    ...ball,
    pos: { ...ball.pos },
    vel: { ...ball.vel },
    spin: { ...ball.spin },
    lastBouncePos: null,
  };

  const dt = 0.02;
  let elapsed = 0;
  for (let i = 0; i < 160; i++) {
    const ev = stepBallPhysics(sim, dt);
    elapsed += dt;
    if (ev.bounced && ev.bouncePos) {
      return { pos: ev.bouncePos, time: elapsed };
    }
    if (ev.hitNet && !ev.netCordClip) {
      return null;
    }
    if (ev.outOfBounds) {
      return { pos: { ...sim.pos, y: 0 }, time: elapsed };
    }
  }
  return null;
}

/**
 * Predict ball position after a fixed lookahead time (used for AI interception before or after bounce).
 */
export function predictBallAtTime(ball: BallState, targetTime: number): Vec3 {
  const sim: BallState = {
    ...ball,
    pos: { ...ball.pos },
    vel: { ...ball.vel },
    spin: { ...ball.spin },
    lastBouncePos: null,
  };
  const dt = 0.02;
  let t = 0;
  while (t < targetTime) {
    stepBallPhysics(sim, Math.min(dt, targetTime - t));
    t += dt;
  }
  return sim.pos;
}
